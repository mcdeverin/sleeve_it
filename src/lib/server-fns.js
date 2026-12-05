import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import {
  catalogProviderStatus,
  getCatalogCard,
  getCatalogCards,
  getSetWithCards,
  listCatalogSets,
  MAX_CARDS_PER_LOOKUP,
  searchCatalogCards,
} from "@/lib/catalog.server";
import { recognizeObjects } from "@/lib/recognition.server";
import { exchangeRates } from "@/lib/rates.server";

/* ------------------------------ catalogue ------------------------------ */

export const searchCatalogue = createServerFn({ method: "GET" })
  .validator(
    z.object({
      term: z.string().max(120).optional(),
      setId: z.string().max(60).optional(),
      rarity: z.string().max(80).optional(),
      page: z.number().int().min(1).max(200).optional(),
      pageSize: z.number().int().min(1).max(60).optional(),
    })
  )
  .handler(async ({ data }) => searchCatalogCards(data));

export const getCardDetail = createServerFn({ method: "GET" })
  .validator(z.object({ cardId: z.string().min(1).max(80) }))
  .handler(async ({ data }) => getCatalogCard(data.cardId));

// Full records, with prices, for cards a list screen already shows (a set checklist
// comes back without prices). Callers ask in batches of MAX_CARDS_PER_LOOKUP.
export const getCardsDetail = createServerFn({ method: "GET" })
  .validator(z.object({ cardIds: z.array(z.string().min(1).max(80)).min(1).max(MAX_CARDS_PER_LOOKUP) }))
  .handler(async ({ data }) => getCatalogCards(data.cardIds));

export const getSetDetail = createServerFn({ method: "GET" })
  .validator(z.object({ setId: z.string().min(1).max(60), page: z.number().int().min(1).max(8).optional() }))
  .handler(async ({ data }) => getSetWithCards(data.setId, data.page || 1));

export const listSets = createServerFn({ method: "GET" }).handler(async () => listCatalogSets());

export const getCatalogueStatus = createServerFn({ method: "GET" }).handler(async () =>
  catalogProviderStatus()
);

// Rates per one US dollar for showing prices in the collector's currency. Null
// if they have never loaded, in which case screens show US dollars.
export const getExchangeRates = createServerFn({ method: "GET" }).handler(async () => exchangeRates());

/* ----------------------------- recognition ----------------------------- */

export const recognizeScan = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      fileUris: z.array(z.string().min(1).max(600)).min(1).max(4),
    })
  )
  .handler(async ({ data, context }) => recognizeObjects(context.getBase44(), data.fileUris));

/* --------------------------- opening sessions --------------------------- */

export const completeOpening = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ sessionId: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const service = context.getBase44().asServiceRole;
    const userId = context.user.id;

    const session = await service.entities.OpeningSession.get(data.sessionId);
    if (!session || session.created_by_id !== userId) {
      throw Object.assign(new Error("Opening session not found"), { status: 404 });
    }
    if (session.status !== "active") {
      throw Object.assign(new Error("This opening session is already closed"), { status: 409 });
    }

    const pulls = await service.entities.OpeningPull.filter({
      opening_session_id: session.id,
    });
    if (!pulls.length) {
      throw Object.assign(new Error("Add at least one pulled card before completing"), {
        status: 400,
      });
    }

    const product = await service.entities.InventoryItem.get(session.product_inventory_id);
    if (!product || product.created_by_id !== userId) {
      throw Object.assign(new Error("The sealed product is no longer in your inventory"), {
        status: 404,
      });
    }

    const sealedQty = Math.max(1, session.sealed_quantity || 1);
    const remaining = Math.max(0, (product.quantity || 0) - sealedQty);

    await service.entities.InventoryItem.update(product.id, {
      quantity: remaining,
      status: remaining === 0 ? "opened" : product.status,
    });

    const created = await service.entities.InventoryItem.bulkCreate(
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
        quantity: pull.quantity || 1,
        condition: "not_assessed",
        status: "owned",
        verification: pull.catalog_id ? "verified" : "unverified",
        confidence: pull.catalog_id ? "matched" : "needs_review",
        opening_session_id: session.id,
        purchase_price: null,
      }))
    );

    const items = Array.isArray(created) ? created : created?.items || [];

    await service.entities.OpeningPull.bulkUpdate(
      pulls.map((pull, index) => ({
        id: pull.id,
        inventory_item_id: items[index]?.id || null,
      }))
    );

    await service.entities.InventoryEvent.bulkCreate([
      {
        inventory_item_id: product.id,
        event_type: "opened",
        quantity_change: -sealedQty,
        note: `Opened ${sealedQty} × ${product.title}`,
        related_session_id: session.id,
      },
      ...items.map((item) => ({
        inventory_item_id: item.id,
        event_type: "created",
        quantity_change: item.quantity || 1,
        note: "Added from an opening session",
        related_session_id: session.id,
      })),
    ]);

    await service.entities.OpeningSession.update(session.id, {
      status: "completed",
      completed_date: new Date().toISOString(),
      packs_opened: session.packs_opened || pulls.reduce((sum, p) => sum + (p.quantity || 1), 0),
    });

    return { ok: true, itemsAdded: items.length, sealedRemaining: remaining };
  });

export const reverseOpening = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ sessionId: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const service = context.getBase44().asServiceRole;
    const userId = context.user.id;

    const session = await service.entities.OpeningSession.get(data.sessionId);
    if (!session || session.created_by_id !== userId) {
      throw Object.assign(new Error("Opening session not found"), { status: 404 });
    }
    if (session.status !== "completed") {
      throw Object.assign(new Error("Only a completed session can be reversed"), { status: 409 });
    }

    const pulls = await service.entities.OpeningPull.filter({
      opening_session_id: session.id,
    });
    const itemIds = pulls.map((pull) => pull.inventory_item_id).filter(Boolean);

    if (itemIds.length) {
      await service.entities.InventoryItem.bulkUpdate(
        itemIds.map((id) => ({ id, quantity: 0, status: "archived" }))
      );
    }

    const product = await service.entities.InventoryItem.get(session.product_inventory_id).catch(
      () => null
    );
    if (product) {
      const restored = (product.quantity || 0) + Math.max(1, session.sealed_quantity || 1);
      await service.entities.InventoryItem.update(product.id, {
        quantity: restored,
        status: product.status === "opened" ? "owned" : product.status,
      });
      await service.entities.InventoryEvent.create({
        inventory_item_id: product.id,
        event_type: "reversed",
        quantity_change: Math.max(1, session.sealed_quantity || 1),
        note: "Opening session reversed",
        related_session_id: session.id,
      });
    }

    await service.entities.OpeningSession.update(session.id, {
      status: "reversed",
      completed_date: new Date().toISOString(),
    });

    return { ok: true, restoredCards: itemIds.length };
  });