/**
 * Catalogue + pricing provider abstraction.
 * Provider: TCGdex (https://tcgdex.dev), a free, open-source Pokémon TCG
 * database that needs no API key. It supplies card records, set metadata, and
 * TCGplayer (USD) / Cardmarket (EUR) market prices on each card.
 * Swap this module to change providers; the rest of the app only reads the
 * normalised shapes produced here.
 *
 * The app's base currency is the US dollar. A card with no US (TCGplayer) price
 * gets its European (Cardmarket) price converted to dollars as `marketUsd`.
 *
 * TCGdex list endpoints return brief cards (id, number, name, image) without
 * prices, so a page of results is filled in from each card's own record.
 * Every request is cached here because TCGdex asks its users to keep volume
 * considerate.
 */

import { CARD_LOOKUP_BATCH } from "@/lib/catalog-client";
import { exchangeRates } from "@/lib/rates.server";

const REST = "https://api.tcgdex.net/v2/en";
const GRAPHQL = "https://api.tcgdex.net/v2/graphql";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const CARD_TTL = HOUR; // prices refresh about once a day upstream
const SET_TTL = 6 * HOUR;
const SEARCH_TTL = 10 * MINUTE;
const CACHE_LIMIT = 1500;
const DETAIL_CONCURRENCY = 6;
export const MAX_CARDS_PER_LOOKUP = CARD_LOOKUP_BATCH;

// Pokémon TCG Pocket is a phone game: its sets are digital only, so they are
// left out of a catalogue of physical cards.
const DIGITAL_SERIES = new Set(["tcgp"]);

const cache = new Map();

const num = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function requestOnce(url, init) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!response.ok) {
      const error = new Error(
        response.status === 404
          ? "Not found in the catalogue"
          : `Catalogue provider returned ${response.status}`
      );
      error.status = response.status;
      throw error;
    }
    return await response.json();
  } catch (error) {
    if (error.name === "AbortError") {
      const timeout = new Error("The catalogue provider did not answer in time");
      timeout.status = 504;
      throw timeout;
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function send(url, init, attempt = 0) {
  try {
    return await requestOnce(url, init);
  } catch (error) {
    const retryable = error.status === 502 || error.status === 503 || error.status === 504 || error.status === 429;
    if (retryable && attempt < 2) {
      await sleep(400 * (attempt + 1));
      return send(url, init, attempt + 1);
    }
    if (error.status === 404) throw error;
    const wrapped = new Error(
      error.status === 429
        ? "The catalogue provider is rate limiting requests. Try again shortly."
        : "The catalogue provider is unavailable right now."
    );
    wrapped.status = 502;
    throw wrapped;
  }
}

const request = (path) => send(`${REST}${path}`);

async function graphql(query) {
  const payload = await send(GRAPHQL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query }),
  });
  if (!payload?.data) {
    const error = new Error("The catalogue provider is unavailable right now.");
    error.status = 502;
    throw error;
  }
  return payload.data;
}

// A small LRU: Map keeps insertion order, so the first key is the oldest.
// Failed loads are not cached, and concurrent callers share one request.
async function cached(key, loader, ttl) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) {
    cache.delete(key);
    cache.set(key, hit);
    return hit.value;
  }
  const pending = loader();
  cache.set(key, { at: Date.now(), value: pending });
  try {
    const value = await pending;
    cache.set(key, { at: Date.now(), value });
    while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
    return value;
  } catch (error) {
    cache.delete(key);
    throw error;
  }
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  const run = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

const asset = (base, suffix) => (base ? `${base}${suffix}` : null);
const label = (value) => String(value).replace(/([a-z])(\d)/gi, "$1 $2").replace(/-/g, " ");
const CATEGORY = { Pokemon: "Pokémon" };

// The card id is "<set id>-<number>", and both parts may contain dashes.
function setIdOf(card) {
  if (card?.set?.id) return card.set.id;
  if (card?.id && card?.localId && card.id.endsWith(`-${card.localId}`)) {
    return card.id.slice(0, -(card.localId.length + 1));
  }
  return null;
}

// Collector numbers compare without leading zeros: "004" and "4" are the same card.
const numberKey = (value) => String(value || "").toLowerCase().replace(/^0+(?=\d)/, "");

function compareNumbers(a, b) {
  const left = Number.parseInt(a, 10);
  const right = Number.parseInt(b, 10);
  if (Number.isFinite(left) && Number.isFinite(right) && left !== right) return left - right;
  return String(a || "").localeCompare(String(b || ""), "en", { numeric: true });
}

export function normalizeSet(set) {
  if (!set) return null;
  return {
    id: set.id,
    name: set.name,
    series: set.serie?.name || null,
    printedTotal: set.cardCount?.official ?? null,
    total: set.cardCount?.total ?? null,
    releaseDate: set.releaseDate || null,
    symbol: asset(set.symbol, ".png"),
    logo: asset(set.logo, ".png"),
    code: set.abbreviation?.official || set.tcgOnline || null,
  };
}

// Card records only carry a short set summary; the set list fills in the rest.
function mergeSet(primary, fallback) {
  if (!primary) return fallback || null;
  if (!fallback) return primary;
  const merged = { ...fallback };
  for (const [key, value] of Object.entries(primary)) {
    if (value != null) merged[key] = value;
  }
  return merged;
}

function normalizeTcgplayer(prices) {
  if (!prices) return null;
  const entries = Object.entries(prices)
    .filter(([key, entry]) => key !== "unit" && key !== "updated" && entry && typeof entry === "object")
    .map(([key, entry]) => ({
      variant: label(key),
      market: num(entry.marketPrice),
      low: num(entry.lowPrice),
      mid: num(entry.midPrice),
      high: num(entry.highPrice),
      productId: entry.productId ?? null,
    }))
    .filter((entry) => entry.market != null);
  if (!entries.length) return null;
  const best = entries.reduce((a, b) => (b.market > a.market ? b : a));
  return {
    source: "TCGplayer",
    currency: "USD",
    priceType: "market",
    market: best.market,
    variant: best.variant,
    variants: entries.map(({ productId: _productId, ...entry }) => entry),
    updatedAt: prices.updated || null,
    url: best.productId ? `https://www.tcgplayer.com/product/${best.productId}` : null,
  };
}

function normalizeCardmarket(prices, rates) {
  if (!prices) return null;
  const market = num(prices.trend) ?? num(prices.avg);
  if (market == null) return null;
  const eurPerDollar = rates?.rates?.EUR;
  return {
    source: "Cardmarket",
    currency: "EUR",
    priceType: "market",
    market,
    variant: "default",
    variants: [],
    updatedAt: prices.updated || null,
    url: null,
    marketUsd: eurPerDollar ? Math.round((market / eurPerDollar) * 100) / 100 : null,
  };
}

/**
 * Works on a full card record and on a brief list entry. A brief entry has no
 * rarity, artist or prices, so those come back empty until the card's own
 * record is loaded (see getCatalogCards).
 */
export function normalizeCard(card, setInfo = null, rates = null) {
  if (!card) return null;
  return {
    id: card.id,
    name: card.name,
    number: card.localId || null,
    rarity: card.rarity && card.rarity !== "None" ? card.rarity : null,
    artist: card.illustrator || null,
    supertype: CATEGORY[card.category] || card.category || null,
    subtypes: [card.stage, card.trainerType, card.energyType, card.suffix].filter(Boolean).map(label),
    types: card.types || [],
    set: mergeSet(normalizeSet(card.set), setInfo),
    images: { small: asset(card.image, "/low.webp"), large: asset(card.image, "/high.webp") },
    pricing: {
      tcgplayer: normalizeTcgplayer(card.pricing?.tcgplayer),
      cardmarket: normalizeCardmarket(card.pricing?.cardmarket, rates),
    },
  };
}

/** Every set, keyed by id, with a flag for digital-only sets. */
async function setIndex() {
  return cached(
    "sets:index",
    async () => {
      const data = await graphql(
        "{ sets { id name releaseDate logo symbol tcgOnline serie { id name } cardCount { official total } } }"
      );
      const index = new Map();
      for (const set of data.sets || []) {
        if (!set?.id) continue;
        index.set(set.id, { set: normalizeSet(set), digital: DIGITAL_SERIES.has(set.serie?.id) });
      }
      return index;
    },
    SET_TTL
  );
}

const setInfoFor = (index, card) => index.get(setIdOf(card))?.set || null;

async function loadSetRecord(setId) {
  return cached(`set:${setId}`, () => request(`/sets/${encodeURIComponent(setId)}`), SET_TTL);
}

async function loadCard(cardId, index) {
  return cached(
    `card:${cardId}`,
    async () => {
      const [record, rates] = await Promise.all([request(`/cards/${encodeURIComponent(cardId)}`), exchangeRates()]);
      return normalizeCard(record, setInfoFor(index, record), rates);
    },
    CARD_TTL
  );
}

// Fills brief entries in from each card's record. A card whose record fails to
// load keeps its brief details rather than failing the whole page.
async function completeCards(briefs, index) {
  return mapLimit(briefs, DETAIL_CONCURRENCY, async (brief) => {
    try {
      return await loadCard(brief.id, index);
    } catch {
      return normalizeCard(brief, setInfoFor(index, brief));
    }
  });
}

// The set code printed on modern cards (for example MEW) is only on the full
// set record, so card recognition asks for it.
async function addSetCodes(cards) {
  const missing = [...new Set(cards.filter((card) => card.set?.id && !card.set.code).map((card) => card.set.id))];
  const codes = new Map();
  await mapLimit(missing, DETAIL_CONCURRENCY, async (setId) => {
    try {
      codes.set(setId, normalizeSet(await loadSetRecord(setId))?.code || null);
    } catch {
      codes.set(setId, null);
    }
  });
  return cards.map((card) =>
    codes.get(card.set?.id) ? { ...card, set: { ...card.set, code: codes.get(card.set.id) } } : card
  );
}

function newestReleasedSet(index) {
  const today = new Date().toISOString().slice(0, 10);
  let newest = null;
  for (const { set, digital } of index.values()) {
    if (digital || !set.releaseDate || set.releaseDate > today) continue;
    if (!newest || set.releaseDate > newest.releaseDate) newest = set;
  }
  return newest;
}

export async function searchCatalogCards({ term, setId, rarity, page = 1, pageSize = 24, withSetCodes = false }) {
  const size = Math.min(pageSize || 24, 60);
  const index = await setIndex();
  const clean = String(term || "")
    .trim()
    .replace(/[*:"]/g, "")
    .replace(/\s+/g, " ");
  const numberOnly = /^\d+$/.test(clean);

  const params = new URLSearchParams();
  if (clean) {
    if (numberOnly) params.set("localId", numberKey(clean));
    // Short terms match the start of the name; longer ones match anywhere,
    // so "charizard" also finds "Dark Charizard".
    else if (clean.length < 3) params.set("name", `like:${clean}*`);
    else params.set("name", clean);
  }
  if (setId) params.set("set.id", `eq:${setId}`);
  if (rarity) params.set("rarity", rarity);
  if (![...params.keys()].length) {
    const newest = newestReleasedSet(index);
    if (newest) params.set("set.id", `eq:${newest.id}`);
  }

  const matches = await cached(
    `search:${params.toString()}`,
    async () => {
      const list = await request(`/cards?${params.toString()}`);
      const wanted = numberOnly ? numberKey(clean) : null;
      return (Array.isArray(list) ? list : [])
        .filter((card) => !index.get(setIdOf(card))?.digital)
        .filter((card) => !wanted || numberKey(card.localId) === wanted)
        .map((card) => ({ card, set: setInfoFor(index, card) }))
        .sort(
          (a, b) =>
            String(b.set?.releaseDate || "").localeCompare(String(a.set?.releaseDate || "")) ||
            compareNumbers(a.card.localId, b.card.localId)
        )
        .map(({ card }) => card);
    },
    SEARCH_TTL
  );

  const start = (Math.max(1, page) - 1) * size;
  let cards = await completeCards(matches.slice(start, start + size), index);
  if (withSetCodes) cards = await addSetCodes(cards);

  return {
    cards: cards.filter(Boolean),
    page,
    pageSize: size,
    count: cards.length,
    totalCount: matches.length,
  };
}

export async function getCatalogCard(cardId) {
  return loadCard(cardId, await setIndex());
}

/** Full records (with prices) for up to MAX_CARDS_PER_LOOKUP cards, in the order asked. */
export async function getCatalogCards(cardIds) {
  const ids = [...new Set(cardIds)].slice(0, MAX_CARDS_PER_LOOKUP);
  const index = await setIndex();
  const cards = await completeCards(
    ids.map((id) => ({ id })),
    index
  );
  return cards.filter((card) => card?.name);
}

export async function listCatalogSets() {
  const index = await setIndex();
  return [...index.values()]
    .filter((entry) => !entry.digital)
    .map((entry) => entry.set)
    .sort((a, b) => String(b.releaseDate || "").localeCompare(String(a.releaseDate || "")));
}

/**
 * The set and its full checklist. Cards come back as brief entries without
 * prices; screens that need prices load them with getCatalogCards.
 * `page` is kept for callers but the whole checklist is always returned.
 */
export async function getSetWithCards(setId, page = 1) {
  const [record, index] = await Promise.all([loadSetRecord(setId), setIndex()]);
  const set = mergeSet(normalizeSet(record), index.get(setId)?.set);
  const cards = (record?.cards || [])
    .map((card) => normalizeCard(card, set))
    .sort((a, b) => compareNumbers(a.number, b.number));
  return { set, cards, totalCount: cards.length, page };
}

export function catalogProviderStatus() {
  return {
    provider: "TCGdex",
    configured: true,
    note: "Free and open source, with no API key to manage. Card records and prices are cached on the server to keep request volume considerate.",
    covers: "English-language physical cards, set metadata, TCGplayer (USD) and Cardmarket (EUR) market prices, refreshed about once a day.",
  };
}
