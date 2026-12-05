import { APP } from "@/config/app";

// How many cards one getCardsDetail call may look up (the server enforces it too).
export const CARD_LOOKUP_BATCH = 30;

/**
 * The price the app uses for a catalogue card, always in US dollars: the US
 * market (TCGplayer) price, or if there is none, the European (Cardmarket)
 * price converted to dollars. Show it with useMoney().formatPrice.
 */
export function cardPrice(card) {
  const us = card?.pricing?.tcgplayer;
  if (us?.market != null) return us;
  const eu = card?.pricing?.cardmarket;
  if (eu?.marketUsd == null) return null;
  return {
    ...eu,
    currency: "USD",
    market: eu.marketUsd,
    converted: true,
    originalMarket: eu.market,
    originalCurrency: eu.currency,
  };
}

export function priceSourceLabel(price) {
  if (!price) return null;
  if (price.converted) return `${price.source} (Europe) · ${price.priceType}, converted from ${price.originalCurrency}`;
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