import { CONDITIONS, FINISHES } from "@/lib/format";

/**
 * Shared rules for what counts as "owned" and how set progress is measured.
 * Used on the server (collection insights) and in the browser (set pages), so
 * both always agree. Pure functions only: no network, no Base44 client.
 */

// Physical copies the collector holds right now.
export const ACTIVE_STATUSES = ["owned", "for_trade", "for_sale"];
// Copies that left the collection. Never counted as owned.
export const HISTORY_STATUSES = ["sold", "traded", "opened", "archived"];

export const COMPLETION_RULES = [
  {
    value: "all_cards",
    label: "Every card",
    hint: "Counts every card in the set, including secret rares numbered past the printed total.",
  },
  {
    value: "main_set",
    label: "Main set",
    hint: "Counts cards numbered up to the printed total (for example 1–165 of 165), so secret rares are optional.",
  },
];
export const DEFAULT_COMPLETION_RULE = "all_cards";

export const isCompletionRule = (value) => COMPLETION_RULES.some((rule) => rule.value === value);
export const completionRuleLabel = (value) =>
  (COMPLETION_RULES.find((rule) => rule.value === value) || COMPLETION_RULES[0]).label;

export const isActive = (item) => ACTIVE_STATUSES.includes(item?.status);

// "006", "6" and "TG06" -> the leading number, or null when the number has letters first.
function numericPart(number) {
  const match = /^0*(\d+)/.exec(String(number ?? "").trim());
  return match ? Number(match[1]) : null;
}

/**
 * Whether a checklist card counts toward completion under a rule. Under the main
 * set rule a card counts when its number is within the printed total; subsets
 * such as "TG12" or "SV045" sit outside it.
 */
export function countsTowardSet(card, set, rule = DEFAULT_COMPLETION_RULE) {
  if (rule !== "main_set") return true;
  const printed = Number(set?.printedTotal);
  if (!printed) return true; // No printed total published: fall back to every card.
  const value = numericPart(card?.number);
  return value != null && value >= 1 && value <= printed && /^\d+$/.test(String(card.number).trim());
}

/**
 * Progress through one set from the catalogue's checklist and the catalogue ids
 * the collector actively owns. Returns null without a checklist: progress is
 * never estimated.
 */
export function setProgress({ set, checklist, ownedIds, rule = DEFAULT_COMPLETION_RULE }) {
  if (!Array.isArray(checklist) || checklist.length === 0) return null;
  const counted = checklist.filter((card) => countsTowardSet(card, set, rule));
  if (!counted.length) return null;
  const owned = new Set();
  const missing = [];
  for (const card of counted) {
    if (ownedIds.has(card.id)) owned.add(card.id);
    else missing.push(card.id);
  }
  return {
    rule,
    total: counted.length,
    owned: owned.size,
    missing: missing.length,
    missingIds: missing,
    countedIds: counted.map((card) => card.id),
    pct: Math.floor((owned.size / counted.length) * 100),
  };
}

const finishLabel = (value) => FINISHES.find((finish) => finish.value === value)?.label || null;
const conditionLabel = (value) =>
  value && value !== "not_assessed" ? CONDITIONS.find((entry) => entry.value === value)?.label || null : null;

export const isGraded = (item) =>
  item?.object_type === "graded_card" || Boolean(item?.grading_company && item?.grade);

// A few words for one physical copy: "PSA 9", "Graded", "Near mint", "Raw".
export function describeCopy(item) {
  if (isGraded(item)) {
    if (item.grading_company && item.grade) return `${item.grading_company} ${item.grade}`;
    return item.grading_company || "Graded";
  }
  return conditionLabel(item.condition) || "Raw";
}

/** Describe the variant fields that are set on a copy or a wish: finish, language, edition. */
export function describeVariant(item) {
  const parts = [];
  const finish = finishLabel(item?.finish);
  if (finish) parts.push(finish);
  if (item?.language && !/^(en|english)$/i.test(item.language)) parts.push(item.language);
  if (item?.edition) parts.push(item.edition);
  return parts.join(" · ");
}

/**
 * Break active copies of one print down by raw/graded, grade and listing
 * status. Quantities are respected: a row with quantity 3 is three copies.
 */
export function copyBreakdown(items) {
  const active = (items || []).filter(isActive);
  const qty = (item) => Math.max(1, Number(item.quantity) || 1);
  const groups = new Map();
  let raw = 0;
  let graded = 0;
  let forTrade = 0;
  let forSale = 0;
  for (const item of active) {
    const n = qty(item);
    if (isGraded(item)) graded += n;
    else raw += n;
    if (item.status === "for_trade") forTrade += n;
    if (item.status === "for_sale") forSale += n;
    const variant = describeVariant(item);
    const label = [describeCopy(item), variant].filter(Boolean).join(", ");
    groups.set(label, (groups.get(label) || 0) + n);
  }
  return {
    count: raw + graded,
    raw,
    graded,
    forTrade,
    forSale,
    groups: [...groups.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
  };
}

/**
 * Whether a copy matches the variant the collector is looking at. A field that
 * is unknown on either side matches, so "not set" never hides a copy.
 */
export function sameVariant(item, wanted) {
  const fields = ["finish", "language", "edition"];
  return fields.every((field) => {
    const a = item?.[field];
    const b = wanted?.[field];
    if (!a || !b) return true;
    return String(a).toLowerCase() === String(b).toLowerCase();
  });
}

/** A wishlist row in a form the scanner can show: what is wanted and at what price. */
export function describeWish(item) {
  const condition = conditionLabel(item.condition);
  const grade = isGraded(item) ? describeCopy(item) : null;
  return {
    id: item.id,
    quantity: Math.max(1, Number(item.quantity) || 1),
    variant: describeVariant(item) || null,
    condition: grade || condition,
    targetPrice: item.target_price != null && Number(item.target_price) > 0 ? Number(item.target_price) : null,
  };
}
