import { APP, CURRENCY_SYMBOL } from "@/config/app";

export const CONDITIONS = [
  { value: "not_assessed", label: "Not assessed" },
  { value: "near_mint", label: "Near mint" },
  { value: "lightly_played", label: "Lightly played" },
  { value: "moderately_played", label: "Moderately played" },
  { value: "heavily_played", label: "Heavily played" },
  { value: "damaged", label: "Damaged" },
];

export const STATUSES = [
  { value: "owned", label: "Owned" },
  { value: "wishlist", label: "Wishlist" },
  { value: "for_trade", label: "For trade" },
  { value: "for_sale", label: "For sale" },
  { value: "sold", label: "Sold" },
  { value: "traded", label: "Traded" },
  { value: "opened", label: "Opened" },
  { value: "archived", label: "Archived" },
];

export const FINISHES = [
  { value: "normal", label: "Normal" },
  { value: "holo", label: "Holo" },
  { value: "reverse_holo", label: "Reverse holo" },
  { value: "first_edition", label: "1st edition" },
  { value: "unlimited", label: "Unlimited" },
  { value: "shadowless", label: "Shadowless" },
  { value: "promo", label: "Promo" },
  { value: "other", label: "Other" },
];

export const OBJECT_TYPES = [
  { value: "raw_card", label: "Raw card" },
  { value: "graded_card", label: "Graded card" },
  { value: "sealed_product", label: "Sealed product" },
  { value: "custom", label: "Custom item" },
];

export const PRODUCT_TYPES = [
  { value: "booster_pack", label: "Booster pack" },
  { value: "sleeved_booster", label: "Sleeved booster" },
  { value: "booster_bundle", label: "Booster bundle" },
  { value: "booster_box", label: "Booster box" },
  { value: "elite_trainer_box", label: "Elite Trainer Box" },
  { value: "pokemon_center_etb", label: "Pokémon Center ETB" },
  { value: "tin", label: "Tin" },
  { value: "mini_tin", label: "Mini tin" },
  { value: "collection_box", label: "Collection box" },
  { value: "premium_collection", label: "Premium collection" },
  { value: "blister", label: "Blister pack" },
  { value: "theme_deck", label: "Theme deck" },
  { value: "battle_deck", label: "Battle deck" },
  { value: "other_sealed", label: "Other sealed" },
];

const labelFrom = (list, value) => list.find((entry) => entry.value === value)?.label || null;

export const conditionLabel = (value) => labelFrom(CONDITIONS, value);
export const statusLabel = (value) => labelFrom(STATUSES, value);
export const productTypeLabel = (value) => labelFrom(PRODUCT_TYPES, value);
export const objectTypeLabel = (value) => labelFrom(OBJECT_TYPES, value);

export function formatMoney(value, currency = APP.currency) {
  if (value == null || !Number.isFinite(Number(value))) return null;
  const amount = Number(value);
  const symbol = CURRENCY_SYMBOL[currency] || "";
  const digits = amount >= 1000 ? 0 : 2;
  return `${symbol}${amount.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

export function formatDate(value, opts = {}) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
    ...opts,
  });
}

export function relativeTime(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const diff = Date.now() - date.getTime();
  const days = Math.floor(diff / 86400000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} ${months === 1 ? "month" : "months"} ago`;
  const years = Math.floor(months / 12);
  return `${years} ${years === 1 ? "year" : "years"} ago`;
}

export const priceOf = (item) => {
  if (item?.personal_value != null) return { value: item.personal_value, personal: true };
  if (item?.market_value != null) return { value: item.market_value, personal: false };
  return null;
};

export const itemValue = (item) => {
  const price = priceOf(item);
  if (!price) return 0;
  return price.value * (item.quantity || 1);
};