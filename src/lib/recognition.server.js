import { searchCatalogCards } from "@/lib/catalog.server";

/**
 * Visual recognition. The model only reads what is printed on the object; every
 * catalogue fact shown to the user comes from the structured catalogue below.
 */

const SCHEMA = {
  type: "object",
  properties: {
    objects: {
      type: "array",
      items: {
        type: "object",
        properties: {
          kind: {
            type: "string",
            enum: ["raw_card", "graded_card", "sealed_product", "receipt", "unknown"],
          },
          card_name: { type: ["string", "null"] },
          collector_number: { type: ["string", "null"] },
          set_code: { type: ["string", "null"] },
          set_hint: { type: ["string", "null"] },
          rarity_hint: { type: ["string", "null"] },
          language: { type: ["string", "null"] },
          grading_company: { type: ["string", "null"] },
          grade: { type: ["string", "null"] },
          cert_number: { type: ["string", "null"] },
          product_name: { type: ["string", "null"] },
          product_type: { type: ["string", "null"] },
          barcode: { type: ["string", "null"] },
          visible_text: { type: ["string", "null"] },
          confidence: { type: "string", enum: ["high", "medium", "low"] },
        },
        required: ["kind", "confidence"],
      },
    },
  },
  required: ["objects"],
};

const PROMPT = `You are the recognition engine inside a Pokémon Trading Card Game collection app. Analyse the photograph a collector just took.

Identify every distinct physical object you can genuinely see: raw single cards, graded cards in slabs, sealed products (booster packs, bundles, booster boxes, elite trainer boxes, tins, collection boxes, blisters, theme decks, promo packaging), and printed receipts.

Hard rules:
- Report only what you can actually read or recognise. Never invent a card name, set, number, grade, barcode or product name.
- If a field is unreadable or not present, return null for it. Do not guess.
- Read the printed text: the card name at the top of the card, the collector number (for example "006/165"), the set code near the number, the grading label, the product name, the barcode digits.
- card_name is the exact printed name including suffixes such as ex, V, VMAX, GX, VSTAR, and any owner prefix such as "Dark" or "Blaine's".
- collector_number is only the number part, for example "006/165" or "TG12/TG30".
- product_type for sealed items must be one of: booster_pack, sleeved_booster, booster_bundle, booster_box, elite_trainer_box, pokemon_center_etb, tin, mini_tin, collection_box, premium_collection, blister, theme_deck, battle_deck, other_sealed.
- confidence reflects only how clearly the identifying text could be read: high, medium or low.
- If two cards are the same card, return two objects only when there are genuinely two physical cards.
- Never describe what is inside a sealed product. You cannot see it.

Return JSON only, matching the schema.`;

const normalize = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

// "004" printed on a card and "4" read from a photo are the same number.
const collectorNumber = (value) => normalize(value).replace(/^0+(?=\d)/, "");

function scoreCandidate(card, object) {
  const wantedName = normalize(object.card_name);
  const wantedNumber = collectorNumber((object.collector_number || "").split("/")[0]);
  const wantedSet = normalize(object.set_hint || object.set_code);

  let score = 0;
  const cardName = normalize(card.name);
  if (wantedName && cardName === wantedName) score += 0.55;
  else if (wantedName && (cardName.startsWith(wantedName) || cardName.includes(wantedName))) score += 0.4;
  else score += 0.05;

  const cardNumber = collectorNumber(card.number);
  if (wantedNumber && cardNumber === wantedNumber) score += 0.3;
  else if (wantedNumber && cardNumber.startsWith(wantedNumber)) score += 0.15;

  if (wantedSet) {
    const setName = normalize(card.set?.name);
    const setCode = normalize(card.set?.code);
    if (setName.includes(wantedSet) || setCode === wantedSet || wantedSet.includes(setName)) score += 0.15;
  } else {
    score += 0.05;
  }

  return Math.min(score, 1);
}

async function findCandidates(object) {
  const term = object.card_name || object.product_name;
  if (!term) return [];
  try {
    const { cards } = await searchCatalogCards({ term, pageSize: 16, withSetCodes: true });
    return cards
      .map((card) => ({ card, score: scoreCandidate(card, object) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
  } catch {
    return [];
  }
}

function reviewState(bestScore, modelConfidence) {
  if (bestScore >= 0.8 && modelConfidence !== "low") return "matched";
  if (bestScore >= 0.3) return "needs_review";
  return "unidentified";
}

export async function recognizeObjects(base44, fileUris) {
  const detections = [];
  const failures = [];

  for (const fileUri of fileUris) {
    let payload;
    try {
      payload = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt: PROMPT,
        file_urls: [fileUri],
        response_json_schema: SCHEMA,
      });
    } catch (error) {
      failures.push({ file_uri: fileUri, message: error?.message || "Recognition failed" });
      continue;
    }

    const objects = Array.isArray(payload?.objects) ? payload.objects : [];
    for (const object of objects) {
      if (!object || object.kind === "unknown") continue;
      const isCard = object.kind === "raw_card" || object.kind === "graded_card";
      const scored = isCard ? await findCandidates(object) : [];
      const best = scored[0] || null;

      detections.push({
        image_uri: fileUri,
        kind: object.kind,
        extracted: object,
        candidates: scored.map((entry) => entry.card),
        match: best ? best.card : null,
        quality: isCard
          ? reviewState(best ? best.score : 0, object.confidence)
          : object.product_name
            ? "needs_review"
            : "unidentified",
        quantity: 1,
      });
    }
  }

  return { detections, failures };
}