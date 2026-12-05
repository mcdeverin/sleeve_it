import { getSetWithCards } from "@/lib/catalog.server";
import {
  ACTIVE_STATUSES,
  DEFAULT_COMPLETION_RULE,
  copyBreakdown,
  countsTowardSet,
  describeCopy,
  describeVariant,
  describeWish,
  isCompletionRule,
  setProgress,
} from "@/lib/collection-rules";

/**
 * Collection intelligence for identified catalogue cards: what the signed-in
 * collector owns, wants and still needs. Every answer comes from their own
 * InventoryItem records and the public catalogue checklist; nothing is
 * estimated. Pass the visitor's client (entity access rules apply) and their id:
 * every query is also filtered to records they created, because an admin's
 * access rules can read everyone's inventory.
 */

const PAGE = 1000;
const MAX_ROWS = 5000;

// Walks a filter with cursors so large collections are not cut off at one page.
async function allRows(entity, query, options = {}) {
  const rows = [];
  let page = await entity.filter(query, { limit: PAGE, ...options });
  rows.push(...(page?.items || []));
  while (page?.has_more && page.next_cursor && rows.length < MAX_ROWS) {
    page = await entity.filter(query, { cursor: page.next_cursor, limit: PAGE });
    rows.push(...(page?.items || []));
  }
  return { rows, truncated: Boolean(page?.has_more) };
}

async function completionRule(base44, userId) {
  try {
    const page = await base44.entities.UserProfile.filter({ created_by_id: userId }, { limit: 1 });
    const rule = page?.items?.[0]?.set_completion_rule;
    return isCompletionRule(rule) ? rule : DEFAULT_COMPLETION_RULE;
  } catch {
    return DEFAULT_COMPLETION_RULE;
  }
}

async function setContext(base44, userId, setId, rule) {
  let detail;
  try {
    detail = await getSetWithCards(setId);
  } catch {
    return { id: setId, available: false };
  }
  const checklist = (detail?.cards || []).map((card) => ({ id: card.id, number: card.number }));
  if (!checklist.length) return { id: setId, name: detail?.set?.name || null, available: false };

  // Distinct prints the collector holds from this checklist. Matching on the
  // catalogue ids, not set_id, also counts rows imported without a set.
  const { rows: ownedIds, truncated } = await allRows(
    base44.entities.InventoryItem,
    {
      created_by_id: userId,
      status: { $in: ACTIVE_STATUSES },
      catalog_id: { $in: checklist.map((card) => card.id) },
    },
    { distinct: "catalog_id" }
  );
  const owned = new Set(ownedIds.filter(Boolean));
  const progress = setProgress({ set: detail.set, checklist, ownedIds: owned, rule });
  return {
    id: setId,
    available: Boolean(progress),
    name: detail.set?.name || null,
    printedTotal: detail.set?.printedTotal ?? null,
    progress: progress
      ? { rule, total: progress.total, owned: progress.owned, missing: progress.missing, pct: progress.pct }
      : null,
    collecting: owned.size > 0,
    partial: truncated,
    // Per checklist card, whether it counts under the rule and whether it is owned.
    lookup: new Map(
      checklist.map((card) => [card.id, { counts: countsTowardSet(card, detail.set, rule), owned: owned.has(card.id) }])
    ),
  };
}

async function folderNames(base44, userId, folderIds) {
  if (!folderIds.length) return new Map();
  try {
    const { rows } = await allRows(base44.entities.CollectionFolder, {
      created_by_id: userId,
      id: { $in: folderIds },
    });
    return new Map(rows.map((folder) => [folder.id, folder.name]));
  } catch {
    return new Map();
  }
}

async function otherPrintCount(base44, userId, name, cardId) {
  if (!name) return 0;
  try {
    const { rows } = await allRows(
      base44.entities.InventoryItem,
      { created_by_id: userId, title: name, status: { $in: ACTIVE_STATUSES } },
      { distinct: "catalog_id" }
    );
    return rows.filter((id) => id && id !== cardId).length;
  } catch {
    return 0;
  }
}

/**
 * @param base44 the visitor's client
 * @param userId the visitor's user id
 * @param cards [{ id, setId, name }] catalogue cards, at most 30
 */
export async function collectionInsights(base44, userId, cards) {
  const unique = [...new Map(cards.map((card) => [card.id, card])).values()];
  const ids = unique.map((card) => card.id);
  const setIds = [...new Set(unique.map((card) => card.setId).filter(Boolean))];
  const rule = await completionRule(base44, userId);

  const [{ rows: records, truncated }, sets] = await Promise.all([
    allRows(base44.entities.InventoryItem, {
      created_by_id: userId,
      catalog_id: { $in: ids },
      status: { $in: [...ACTIVE_STATUSES, "wishlist"] },
    }),
    Promise.all(setIds.map((setId) => setContext(base44, userId, setId, rule))),
  ]);
  const setById = new Map(sets.map((set) => [set.id, set]));

  const folderIds = [
    ...new Set(
      records.filter((row) => row.status !== "wishlist").flatMap((row) => (Array.isArray(row.folder_ids) ? row.folder_ids : []))
    ),
  ];
  const [folders, otherPrints] = await Promise.all([
    folderNames(base44, userId, folderIds),
    Promise.all(unique.map((card) => otherPrintCount(base44, userId, card.name, card.id))),
  ]);

  const result = {};
  unique.forEach((card, index) => {
    const rows = records.filter((row) => row.catalog_id === card.id);
    const active = rows.filter((row) => ACTIVE_STATUSES.includes(row.status));
    const wishes = rows.filter((row) => row.status === "wishlist");
    const set = setById.get(card.setId);
    const inSet = set?.lookup?.get(card.id) || null;
    const copies = active.map((row) => ({
      id: row.id,
      label: [describeCopy(row), describeVariant(row)].filter(Boolean).join(", "),
      status: row.status,
      quantity: Math.max(1, Number(row.quantity) || 1),
      finish: row.finish || null,
      language: row.language || null,
      edition: row.edition || null,
      graded: row.object_type === "graded_card" || Boolean(row.grading_company && row.grade),
      storage: (row.folder_ids || []).map((id) => folders.get(id)).filter(Boolean),
    }));
    result[card.id] = {
      owned: copyBreakdown(active),
      copies,
      wishlist: wishes.map(describeWish),
      otherPrints: otherPrints[index],
      storage: [...new Set(copies.flatMap((copy) => copy.storage))],
      set: inSet ? { id: card.setId, counts: inSet.counts, ownedPrint: inSet.owned } : null,
    };
  });

  const setsOut = {};
  for (const set of sets) {
    setsOut[set.id] = {
      id: set.id,
      name: set.name || null,
      available: set.available,
      printedTotal: set.printedTotal ?? null,
      progress: set.progress || null,
      collecting: Boolean(set.collecting),
      partial: Boolean(set.partial),
    };
  }

  return { rule, cards: result, sets: setsOut, partial: truncated || sets.some((set) => set.partial) };
}
