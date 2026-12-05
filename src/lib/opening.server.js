import { ACTIVE_STATUSES } from "@/lib/collection-rules";

/**
 * Completing and reversing a pack opening. These change several records, so
 * each one:
 *  - acts with the collector's own client (entity access rules apply) and also
 *    checks that every session, pull and inventory record it touches was created
 *    by them, because an admin's access rules can reach everyone's records;
 *  - claims the session with a conditional update first, so a repeated or
 *    concurrent request cannot run the same opening twice;
 *  - undoes the steps it already made if a later step fails, then releases
 *    the session so the collector can try again.
 */

const fail = (message, status) => Object.assign(new Error(message), { status });
const asArray = (value) => (Array.isArray(value) ? value : value?.items || []);
const qty = (value) => Math.max(1, Number(value) || 1);

async function ownedRecord(entity, id, userId, message) {
  const record = id ? await entity.get(id).catch(() => null) : null;
  if (!record || record.created_by_id !== userId) throw fail(message, 404);
  return record;
}

// Only pulls the collector created for this session. Anyone can create an
// OpeningPull row naming any session id, so the owner filter is essential.
async function sessionPulls(base44, sessionId, userId) {
  const page = await base44.entities.OpeningPull.filter(
    { opening_session_id: sessionId, created_by_id: userId },
    { limit: 1000 }
  );
  return asArray(page);
}

async function claim(base44, sessionId, from, to) {
  const result = await base44.entities.OpeningSession.updateMany(
    { id: sessionId, status: from },
    { $set: { status: to } }
  );
  return result?.updated === 1;
}

async function rollback(steps) {
  const problems = [];
  for (const step of steps.reverse()) {
    try {
      await step();
    } catch (error) {
      problems.push(error?.message || String(error));
    }
  }
  return problems;
}

export async function completeOpeningSession(base44, userId, sessionId) {
  const db = base44.entities;
  const session = await ownedRecord(db.OpeningSession, sessionId, userId, "Opening session not found");
  if (session.status !== "active") throw fail("This opening session is already closed", 409);

  const pulls = await sessionPulls(base44, session.id, userId);
  if (!pulls.length) throw fail("Add at least one pulled card before completing", 400);
  if (pulls.some((pull) => pull.inventory_item_id)) {
    throw fail("Some pulls are already linked to collection items. Remove and re-add them, then try again.", 409);
  }

  const product = await ownedRecord(
    db.InventoryItem,
    session.product_inventory_id,
    userId,
    "The sealed product is no longer in your inventory"
  );
  if (!ACTIVE_STATUSES.includes(product.status)) {
    throw fail("The sealed product is no longer in your collection", 409);
  }
  const sealedQty = qty(session.sealed_quantity);
  // Values copied now, so undo restores what was read even if the record object changes.
  const original = { quantity: product.quantity, status: product.status };
  const before = Number(original.quantity) || 0;
  if (before < sealedQty) {
    throw fail(`You have ${before} of this product, so ${sealedQty} cannot be opened`, 409);
  }

  // Items from an earlier attempt that did not finish cleanly: never add twice.
  const leftovers = asArray(
    await db.InventoryItem.filter(
      { opening_session_id: session.id, created_by_id: userId, status: { $ne: "archived" } },
      { limit: 1 }
    )
  );
  if (leftovers.length) {
    throw fail("Cards from this opening are already in your collection. Reverse the session before completing it again.", 409);
  }

  if (!(await claim(base44, session.id, "active", "completing"))) {
    throw fail("This opening is already being completed", 409);
  }

  const undo = [];
  try {
    const remaining = before - sealedQty;
    // Conditional on the quantity read above, so two openings cannot both take the last box.
    const taken = await db.InventoryItem.updateMany(
      { id: product.id, quantity: original.quantity },
      { $set: { quantity: remaining, status: remaining === 0 ? "opened" : original.status } }
    );
    if (taken?.updated !== 1) throw fail("The product changed while completing. Reload and try again.", 409);
    undo.push(() => db.InventoryItem.update(product.id, original));

    const created = asArray(
      await db.InventoryItem.bulkCreate(
        pulls.map((pull) => ({
          object_type: "raw_card",
          title: pull.card_title,
          catalog_source: "tcgdex",
          catalog_id: pull.catalog_id || null,
          set_id: pull.set_id || null,
          set_name: pull.set_name || null,
          card_number: pull.card_number || null,
          rarity: pull.rarity || null,
          image_url: pull.image_url || null,
          quantity: qty(pull.quantity),
          condition: "not_assessed",
          status: "owned",
          verification: pull.catalog_id ? "verified" : "unverified",
          confidence: pull.catalog_id ? "matched" : "needs_review",
          opening_session_id: session.id,
          purchase_price: null,
        }))
      )
    );
    const createdIds = created.map((item) => item.id).filter(Boolean);
    undo.push(() => Promise.all(createdIds.map((id) => db.InventoryItem.delete(id))));
    if (createdIds.length !== pulls.length) throw fail("Not every pulled card could be added. Nothing was changed.", 500);

    await db.OpeningPull.bulkUpdate(pulls.map((pull, index) => ({ id: pull.id, inventory_item_id: created[index].id })));
    undo.push(() => db.OpeningPull.bulkUpdate(pulls.map((pull) => ({ id: pull.id, inventory_item_id: null }))));

    const events = asArray(
      await db.InventoryEvent.bulkCreate([
        {
          inventory_item_id: product.id,
          event_type: "opened",
          quantity_change: -sealedQty,
          note: `Opened ${sealedQty} × ${product.title}`,
          related_session_id: session.id,
        },
        ...created.map((item) => ({
          inventory_item_id: item.id,
          event_type: "created",
          quantity_change: qty(item.quantity),
          note: "Added from an opening session",
          related_session_id: session.id,
        })),
      ])
    );
    const eventIds = events.map((event) => event.id).filter(Boolean);
    undo.push(() => Promise.all(eventIds.map((id) => db.InventoryEvent.delete(id))));

    await db.OpeningSession.update(session.id, {
      status: "completed",
      completed_date: new Date().toISOString(),
      packs_opened: session.packs_opened || pulls.reduce((sum, pull) => sum + qty(pull.quantity), 0),
    });

    return { ok: true, itemsAdded: created.length, sealedRemaining: remaining };
  } catch (error) {
    const problems = await rollback(undo);
    await db.OpeningSession.update(session.id, { status: "active" }).catch(() => {});
    if (problems.length) {
      throw fail(`${error?.message || "Completing failed"}. Some changes could not be undone; check the collection before retrying.`, 500);
    }
    throw error;
  }
}

export async function reverseOpeningSession(base44, userId, sessionId) {
  const db = base44.entities;
  const session = await ownedRecord(db.OpeningSession, sessionId, userId, "Opening session not found");
  if (session.status !== "completed") throw fail("Only a completed session can be reversed", 409);

  const pulls = await sessionPulls(base44, session.id, userId);
  const linkedIds = [...new Set(pulls.map((pull) => pull.inventory_item_id).filter(Boolean))];
  // Only items this session created for this collector, and only while still held:
  // a pulled card sold or traded since keeps its history.
  const items = (
    await Promise.all(linkedIds.map((id) => db.InventoryItem.get(id).catch(() => null)))
  ).filter(
    (item) =>
      item && item.created_by_id === userId && item.opening_session_id === session.id && ACTIVE_STATUSES.includes(item.status)
  );
  const product = session.product_inventory_id
    ? await db.InventoryItem.get(session.product_inventory_id).catch(() => null)
    : null;
  const ownProduct = product && product.created_by_id === userId ? product : null;
  const originalProduct = ownProduct ? { quantity: ownProduct.quantity, status: ownProduct.status } : null;
  const originalItems = items.map((item) => ({ id: item.id, quantity: item.quantity, status: item.status }));

  if (!(await claim(base44, session.id, "completed", "reversing"))) {
    throw fail("This opening is already being reversed", 409);
  }

  const undo = [];
  try {
    if (items.length) {
      await db.InventoryItem.bulkUpdate(items.map((item) => ({ id: item.id, quantity: 0, status: "archived" })));
      undo.push(() => db.InventoryItem.bulkUpdate(originalItems));
    }

    if (ownProduct) {
      const sealedQty = qty(session.sealed_quantity);
      const restored = (Number(originalProduct.quantity) || 0) + sealedQty;
      const put = await db.InventoryItem.updateMany(
        { id: ownProduct.id, quantity: originalProduct.quantity },
        { $set: { quantity: restored, status: originalProduct.status === "opened" ? "owned" : originalProduct.status } }
      );
      if (put?.updated !== 1) throw fail("The product changed while reversing. Reload and try again.", 409);
      undo.push(() => db.InventoryItem.update(ownProduct.id, originalProduct));
      await db.InventoryEvent.create({
        inventory_item_id: ownProduct.id,
        event_type: "reversed",
        quantity_change: sealedQty,
        note: "Opening session reversed",
        related_session_id: session.id,
      });
    }

    await db.OpeningSession.update(session.id, { status: "reversed", completed_date: new Date().toISOString() });
    return {
      ok: true,
      restoredCards: items.length,
      keptCards: linkedIds.length - items.length,
      productRestored: Boolean(ownProduct),
    };
  } catch (error) {
    const problems = await rollback(undo);
    await db.OpeningSession.update(session.id, { status: "completed" }).catch(() => {});
    if (problems.length) {
      throw fail(`${error?.message || "Reversing failed"}. Some changes could not be undone; check the collection before retrying.`, 500);
    }
    throw error;
  }
}
