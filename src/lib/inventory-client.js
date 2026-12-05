import { ACTIVE_STATUSES } from "@/lib/collection-rules";

/**
 * Catalogue ids of the prints the collector actively holds (owned, for trade or
 * for sale), read as distinct values page by page so a large collection is not
 * cut off. Always filtered to the collector: an admin's access rules can read
 * everyone's inventory.
 */
export async function ownedCatalogIds(base44, userId, extraQuery = {}) {
  const ids = new Set();
  const query = { created_by_id: userId, status: { $in: ACTIVE_STATUSES }, ...extraQuery };
  let page = await base44.entities.InventoryItem.filter(query, { distinct: "catalog_id", limit: 1000 });
  for (let guard = 0; guard < 25; guard += 1) {
    (page?.items || []).forEach((id) => id && ids.add(id));
    if (!page?.has_more || !page.next_cursor) break;
    page = await base44.entities.InventoryItem.filter(query, { cursor: page.next_cursor, limit: 1000 });
  }
  return ids;
}

/** Every inventory record the collector created, page by page (for exports). */
export async function allInventory(base44, userId) {
  const rows = [];
  const query = { created_by_id: userId };
  let page = await base44.entities.InventoryItem.filter(query, { sort: "-created_date", limit: 1000 });
  for (let guard = 0; guard < 50; guard += 1) {
    rows.push(...(page?.items || []));
    if (!page?.has_more || !page.next_cursor) break;
    page = await base44.entities.InventoryItem.filter(query, { cursor: page.next_cursor, limit: 1000 });
  }
  return rows;
}

/** Deletes every record of one entity that the collector created, batch by batch. */
export async function deleteAllMine(entity, userId) {
  for (let guard = 0; guard < 100; guard += 1) {
    const result = await entity.deleteMany({ created_by_id: userId });
    if (!result?.has_more) return;
  }
}
