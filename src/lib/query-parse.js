const FILLER = /\b(all|show|find|me|my|the|cards?|of|from|in|with|please)\b/gi;

const RARITIES = [
  "special illustration rare",
  "illustration rare",
  "secret rare",
  "ultra rare",
  "double rare",
  "holo rare",
  "rare holo",
  "promo",
  "common",
  "uncommon",
  "rare",
];

/**
 * A small deterministic parser: turns a sentence into the structured filters the
 * catalogue provider understands. It never invents results; anything it cannot
 * parse stays a plain name search.
 */
export function parseCatalogueQuery(input) {
  const raw = String(input || "").trim();
  const result = { term: raw, rarity: "", yearBefore: null, maxPrice: null };

  if (!raw) return result;

  let working = raw;

  const priceMatch = working.match(/(?:under|below|less than)\s*\$?\s*(\d+(?:\.\d+)?)/i);
  if (priceMatch) {
    result.maxPrice = Number(priceMatch[1]);
    working = working.replace(priceMatch[0], " ");
  }

  const yearMatch = working.match(/(?:before|prior to)\s*(\d{4})/i);
  if (yearMatch) {
    result.yearBefore = Number(yearMatch[1]);
    working = working.replace(yearMatch[0], " ");
  }

  const lower = working.toLowerCase();
  const rarity = RARITIES.find((entry) => lower.includes(entry));
  if (rarity) {
    result.rarity = rarity.replace(/\b\w/g, (char) => char.toUpperCase());
    working = working.replace(new RegExp(rarity, "i"), " ");
  }

  const term = working
    .replace(FILLER, " ")
    .replace(/[^\w\s'.-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  result.term = term;
  return result;
}

export function applyClientFilters(cards, { maxPrice, yearBefore, priceOf }) {
  return cards.filter((card) => {
    if (yearBefore) {
      const year = card.set?.releaseDate ? Number(card.set.releaseDate.slice(0, 4)) : null;
      if (!year || year >= yearBefore) return false;
    }
    if (maxPrice != null) {
      const price = priceOf(card);
      if (!price || price.market == null || price.market > maxPrice) return false;
    }
    return true;
  });
}