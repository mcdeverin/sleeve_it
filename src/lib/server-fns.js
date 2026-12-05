import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import {
  catalogProviderStatus,
  getCatalogCard,
  getCatalogCards,
  getSetWithCards,
  listCatalogSets,
  MAX_CARDS_PER_LOOKUP,
  searchCatalogCards,
} from "@/lib/catalog.server";
import { recognizeObjects } from "@/lib/recognition.server";
import { collectionInsights } from "@/lib/collection.server";
import { completeOpeningSession, reverseOpeningSession } from "@/lib/opening.server";
import { MAX_SCAN_PHOTOS } from "@/lib/scan-rules";
import { exchangeRates } from "@/lib/rates.server";

/* ------------------------------ catalogue ------------------------------ */

export const searchCatalogue = createServerFn({ method: "GET" })
  .validator(
    z.object({
      term: z.string().max(120).optional(),
      setId: z.string().max(60).optional(),
      rarity: z.string().max(80).optional(),
      page: z.number().int().min(1).max(200).optional(),
      pageSize: z.number().int().min(1).max(60).optional(),
    })
  )
  .handler(async ({ data }) => searchCatalogCards(data));

export const getCardDetail = createServerFn({ method: "GET" })
  .validator(z.object({ cardId: z.string().min(1).max(80) }))
  .handler(async ({ data }) => getCatalogCard(data.cardId));

// Full records, with prices, for cards a list screen already shows (a set checklist
// comes back without prices). Callers ask in batches of MAX_CARDS_PER_LOOKUP.
export const getCardsDetail = createServerFn({ method: "GET" })
  .validator(z.object({ cardIds: z.array(z.string().min(1).max(80)).min(1).max(MAX_CARDS_PER_LOOKUP) }))
  .handler(async ({ data }) => getCatalogCards(data.cardIds));

export const getSetDetail = createServerFn({ method: "GET" })
  .validator(z.object({ setId: z.string().min(1).max(60), page: z.number().int().min(1).max(8).optional() }))
  .handler(async ({ data }) => getSetWithCards(data.setId, data.page || 1));

export const listSets = createServerFn({ method: "GET" }).handler(async () => listCatalogSets());

export const getCatalogueStatus = createServerFn({ method: "GET" }).handler(async () =>
  catalogProviderStatus()
);

// Rates per one US dollar for showing prices in the collector's currency. Null
// if they have never loaded, in which case screens show US dollars.
export const getExchangeRates = createServerFn({ method: "GET" }).handler(async () => exchangeRates());

/* ----------------------------- recognition ----------------------------- */

export const recognizeScan = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      fileUris: z.array(z.string().min(1).max(600)).min(1).max(MAX_SCAN_PHOTOS),
    })
  )
  .handler(async ({ data, context }) => recognizeObjects(context.getBase44(), data.fileUris));

/* ------------------------- collection insights ------------------------- */

// What the signed-in collector owns, wants and still needs for identified cards.
// Read-only: it never changes inventory.
export const getCollectionInsights = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      cards: z
        .array(
          z.object({
            id: z.string().min(1).max(80),
            setId: z.string().max(60).nullable().optional(),
            name: z.string().max(160).nullable().optional(),
          })
        )
        .min(1)
        .max(MAX_CARDS_PER_LOOKUP),
    })
  )
  .handler(async ({ data, context }) => collectionInsights(context.getBase44(), context.user.id, data.cards));

/* --------------------------- opening sessions --------------------------- */

export const completeOpening = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ sessionId: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => completeOpeningSession(context.getBase44(), context.user.id, data.sessionId));

export const reverseOpening = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ sessionId: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => reverseOpeningSession(context.getBase44(), context.user.id, data.sessionId));
