import { secrets } from "base44:runtime";

/**
 * Catalogue + pricing provider abstraction.
 * Provider: Pokémon TCG API (https://pokemontcg.io) — structured card records,
 * set metadata, and TCGplayer (USD) / Cardmarket (EUR) market prices.
 * Swap this module to change providers; the rest of the app only reads the
 * normalised shapes produced here.
 */

const BASE = "https://api.pokemontcg.io/v2";
const cache = new Map();

function apiKey() {
  try {
    return secrets.get("POKEMONTCG_API_KEY") || null;
  } catch {
    return null;
  }
}

const num = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function requestOnce(path) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const key = apiKey();
    const response = await fetch(`${BASE}${path}`, {
      headers: key ? { "X-Api-Key": key } : {},
      signal: controller.signal,
    });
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

async function request(path, attempt = 0) {
  try {
    return await requestOnce(path);
  } catch (error) {
    const retryable = error.status === 502 || error.status === 503 || error.status === 504 || error.status === 429;
    if (retryable && attempt < 2) {
      await sleep(400 * (attempt + 1));
      return request(path, attempt + 1);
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

// Card and set records change rarely, so they are held longer to keep request
// volume inside the provider's anonymous rate limit.
async function cached(key, loader, ttl = 120_000) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.value;
  const value = await loader();
  if (cache.size > 120) cache.clear();
  cache.set(key, { at: Date.now(), value });
  return value;
}

export function normalizeSet(set) {
  if (!set) return null;
  return {
    id: set.id,
    name: set.name,
    series: set.series || null,
    printedTotal: set.printedTotal ?? null,
    total: set.total ?? null,
    releaseDate: set.releaseDate || null,
    symbol: set.images?.symbol || null,
    logo: set.images?.logo || null,
    code: set.ptcgoCode || null,
  };
}

function normalizeTcgplayer(card) {
  const prices = card?.tcgplayer?.prices;
  if (!prices) return null;
  const variants = Object.entries(prices)
    .map(([variant, entry]) => ({
      variant,
      market: num(entry?.market),
      low: num(entry?.low),
      mid: num(entry?.mid),
      high: num(entry?.high),
    }))
    .filter((entry) => entry.market != null);
  if (!variants.length) return null;
  const best = variants.reduce((a, b) => (b.market > a.market ? b : a));
  return {
    source: "TCGplayer",
    currency: "USD",
    priceType: "market",
    market: best.market,
    variant: best.variant,
    variants,
    updatedAt: card?.tcgplayer?.updatedAt || null,
    url: card?.tcgplayer?.url || null,
  };
}

function normalizeCardmarket(card) {
  const prices = card?.cardmarket?.prices;
  if (!prices) return null;
  const market = num(prices.trendPrice) ?? num(prices.averageSellPrice);
  if (market == null) return null;
  return {
    source: "Cardmarket",
    currency: "EUR",
    priceType: "market",
    market,
    variant: "default",
    variants: [],
    updatedAt: card?.cardmarket?.updatedAt || null,
    url: card?.cardmarket?.url || null,
  };
}

export function normalizeCard(card) {
  if (!card) return null;
  return {
    id: card.id,
    name: card.name,
    number: card.number || null,
    rarity: card.rarity || null,
    artist: card.artist || null,
    supertype: card.supertype || null,
    subtypes: card.subtypes || [],
    types: card.types || [],
    set: normalizeSet(card.set),
    images: { small: card.images?.small || null, large: card.images?.large || null },
    pricing: {
      tcgplayer: normalizeTcgplayer(card),
      cardmarket: normalizeCardmarket(card),
    },
  };
}

function buildQuery({ term, setId, rarity }) {
  const parts = [];
  if (setId) parts.push(`set.id:${setId}`);
  if (rarity) parts.push(`rarity:"${rarity}"`);
  if (term) {
    const clean = String(term).trim().replace(/["*]/g, "");
    if (!clean) return parts.join(" ");
    if (/^\d+$/.test(clean)) parts.push(`number:${clean}`);
    else if (/\s/.test(clean)) parts.push(`name:"${clean}"`);
    else parts.push(`name:${clean}*`);
  }
  return parts.join(" ");
}

export async function searchCatalogCards({ term, setId, rarity, page = 1, pageSize = 24 }) {
  const query = buildQuery({ term, setId, rarity });
  const size = Math.min(pageSize || 24, 60);
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(size),
    orderBy: "-set.releaseDate",
  });
  if (query) params.set("q", query);

  const payload = await cached(`search:${params.toString()}`, () => request(`/cards?${params.toString()}`));

  return {
    cards: (payload?.data || []).map(normalizeCard).filter(Boolean),
    page,
    pageSize: size,
    count: payload?.count ?? 0,
    totalCount: payload?.totalCount ?? 0,
  };
}

export async function getCatalogCard(cardId) {
  const payload = await cached(`card:${cardId}`, () => request(`/cards/${encodeURIComponent(cardId)}`), 600_000);
  return normalizeCard(payload?.data);
}

export async function listCatalogSets() {
  return cached(
    "sets",
    async () => {
      const payload = await request("/sets?orderBy=-releaseDate&pageSize=120");
      return (payload?.data || []).map(normalizeSet).filter(Boolean);
    },
    600_000
  );
}

export async function getSetWithCards(setId, page = 1) {
  return cached(`set:${setId}:${page}`, async () => {
    const [setPayload, cardsPayload] = await Promise.all([
      request(`/sets/${encodeURIComponent(setId)}`),
      request(
        `/cards?q=set.id:${encodeURIComponent(setId)}&pageSize=250&page=${page}&orderBy=number`
      ),
    ]);
    return {
      set: normalizeSet(setPayload?.data),
      cards: (cardsPayload?.data || []).map(normalizeCard).filter(Boolean),
      totalCount: cardsPayload?.totalCount ?? 0,
      page,
    };
  }, 600_000);
}

export function catalogProviderStatus() {
  const configured = Boolean(apiKey());
  return {
    provider: "Pokémon TCG API",
    configured,
    note: configured
      ? "An API key is configured, so requests run at the keyed rate limit."
      : "Running without an API key. Cards, sets and prices still load, but the provider's anonymous limit is lower, so lookups can be throttled during heavy browsing. Add POKEMONTCG_API_KEY later from the app dashboard's Secrets page to raise it.",
    covers: "English-language cards, set metadata, TCGplayer and Cardmarket market prices.",
  };
}