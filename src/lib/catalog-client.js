import { APP } from "@/config/app";
import { CURRENCY_SYMBOL } from "@/config/app";

// How many cards one getCardsDetail call may look up (the server enforces it too).
export const CARD_LOOKUP_BATCH = 30;

/** Price helpers shared by every screen. */
export function cardPrice(card) {
  return card?.pricing?.tcgplayer || card?.pricing?.cardmarket || null;
}

export function formatPrice(price) {
  if (!price || price.market == null) return null;
  const symbol = CURRENCY_SYMBOL[price.currency] || "";
  const amount = Number(price.market);
  return `${symbol}${amount.toLocaleString("en-US", {
    minimumFractionDigits: amount >= 1000 ? 0 : 2,
    maximumFractionDigits: amount >= 1000 ? 0 : 2,
  })}`;
}

export function priceSourceLabel(price) {
  if (!price) return null;
  return `${price.source} · ${price.priceType}${price.variant && price.variant !== "default" ? ` · ${price.variant}` : ""}`;
}

export function cardToInventory(card, overrides = {}) {
  const price = cardPrice(card);
  return {
    object_type: "raw_card",
    title: card.name,
    catalog_source: "tcgdex",
    catalog_id: card.id,
    set_id: card.set?.id || null,
    set_name: card.set?.name || null,
    set_series: card.set?.series || null,
    set_release_date: card.set?.releaseDate || null,
    set_total: card.set?.total ?? null,
    set_printed_total: card.set?.printedTotal ?? null,
    card_number: card.number || null,
    rarity: card.rarity || null,
    artist: card.artist || null,
    pokemon: card.name ? [card.name.split(" ")[0]] : [],
    image_url: card.images?.small || null,
    market_value: price ? price.market : null,
    market_value_source: price ? priceSourceLabel(price) : null,
    market_value_updated: price?.updatedAt || null,
    condition: "not_assessed",
    quantity: 1,
    status: "owned",
    verification: "verified",
    confidence: "matched",
    purchase_currency: APP.currency,
    ...overrides,
  };
}