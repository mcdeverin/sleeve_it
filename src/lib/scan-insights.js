import { cardPrice } from "@/lib/catalog-client";
import { sameVariant } from "@/lib/collection-rules";

/**
 * Turns the server's collection insights into what each scanned item means for
 * this collector, taking the whole scan into account: two new cards from the
 * same set move its progress by two, and the second copy of a card scanned
 * twice is a duplicate. Pure function; every number comes from the insights.
 *
 * In "lookup" mode nothing will be saved, so set changes describe what adding
 * every scanned card would do. In "add" mode they follow each item's save choice.
 */

const qty = (value) => Math.max(1, Number(value) || 1);
const hasVariant = (detection) => Boolean(detection.finish || detection.language || detection.edition);

export function analyzeScan(insights, detections, mode = "add") {
  const byKey = {};
  const keptEarlier = new Map();
  const setGain = new Map();
  const summary = { cards: 0, newCards: 0, duplicates: 0, wishlistHits: 0, valueUsd: 0, unpriced: 0, slabs: 0 };
  if (!insights) return { byKey, sets: [], summary };

  for (const detection of detections) {
    if (!detection.card || detection.kind === "receipt") continue;
    const info = insights.cards?.[detection.card.id];
    if (!info) continue;
    const id = detection.card.id;
    const earlier = keptEarlier.get(id) || 0;
    const owned = info.owned?.count || 0;
    const isNew = owned === 0 && earlier === 0;
    const set = info.set ? insights.sets?.[info.set.id] : null;
    const kept = mode === "lookup" || detection.saveAs !== "wishlist";
    const graded = detection.kind === "graded_card";

    const sameVariantCount = hasVariant(detection)
      ? (info.copies || []).filter((copy) => sameVariant(copy, detection)).reduce((sum, copy) => sum + copy.quantity, 0)
      : null;

    summary.cards += 1;
    if (isNew) summary.newCards += 1;
    else if (kept) summary.duplicates += 1;
    if (info.wishlist?.length) summary.wishlistHits += 1;

    if (kept) {
      keptEarlier.set(id, earlier + qty(detection.quantity));
      // A raw market price says nothing about a graded slab, so slabs are left out.
      const price = graded ? null : cardPrice(detection.card);
      if (graded) summary.slabs += 1;
      else if (price?.market != null) summary.valueUsd += price.market * qty(detection.quantity);
      else summary.unpriced += 1;
      if (isNew && info.set?.counts && !info.set.ownedPrint && set?.progress) {
        if (!setGain.has(set.id)) setGain.set(set.id, new Set());
        setGain.get(set.id).add(id);
      }
    }

    byKey[detection.key] = {
      info,
      set:
        set && set.available && info.set
          ? { ...set, counts: info.set.counts, missing: !info.set.ownedPrint }
          : null,
      isNew,
      earlier,
      sameVariantCount,
      completesSet: null,
    };
  }

  const sets = [...setGain.entries()]
    .map(([setId, ids]) => {
      const set = insights.sets[setId];
      const { owned, total, rule } = set.progress;
      const after = Math.min(total, owned + ids.size);
      return {
        id: setId,
        name: set.name,
        rule,
        before: owned,
        after,
        total,
        added: ids.size,
        completes: after >= total && owned < total,
        cardIds: ids,
      };
    })
    .sort((a, b) => Number(b.completes) - Number(a.completes) || b.added - a.added);

  for (const detection of detections) {
    const entry = byKey[detection.key];
    if (!entry) continue;
    const completing = sets.find((set) => set.completes && set.cardIds.has(detection.card.id));
    if (completing) entry.completesSet = { name: completing.name, withOthers: completing.added > 1 };
  }

  return { byKey, sets: sets.map(({ cardIds, ...rest }) => rest), summary };
}

/**
 * An asking price against the market reference, both in US dollars. Null when
 * either is missing: a comparison is never made against an estimate.
 */
export function compareAsking(askingUsd, marketUsd) {
  const asking = Number(askingUsd);
  const market = Number(marketUsd);
  if (!(asking > 0) || !(market > 0)) return null;
  const diff = asking - market;
  const pct = (diff / market) * 100;
  const verdict = Math.abs(pct) < 3 ? "at" : diff < 0 ? "below" : "above";
  return { diff, pct, verdict };
}
