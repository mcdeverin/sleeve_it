import { useMemo } from "react";
import { useQueries } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getCardsDetail } from "@/lib/server-fns";
import { CARD_LOOKUP_BATCH } from "@/lib/catalog-client";

const NO_CARDS = [];

// Module-level so React Query reuses the combined result between renders.
function combineBatches(results) {
  const byId = new Map();
  for (const result of results) {
    for (const card of result.data || []) byId.set(card.id, card);
  }
  return { byId, loading: results.some((result) => result.isPending && result.fetchStatus !== "idle") };
}

/**
 * A set checklist arrives as brief cards without prices or rarity. This loads
 * each card's full record in batches and swaps it in as each batch lands.
 * Cards whose record could not be loaded stay as they were.
 */
export function useCompleteCards(cards, { enabled = true } = {}) {
  const getCards = useServerFn(getCardsDetail);
  const list = cards || NO_CARDS;

  const batches = useMemo(() => {
    const ids = [...new Set(list.map((card) => card.id))];
    const out = [];
    for (let start = 0; start < ids.length; start += CARD_LOOKUP_BATCH) {
      out.push(ids.slice(start, start + CARD_LOOKUP_BATCH));
    }
    return out;
  }, [list]);

  const { byId, loading } = useQueries({
    queries: batches.map((cardIds) => ({
      queryKey: ["catalogue", "cards-detail", cardIds],
      queryFn: () => getCards({ data: { cardIds } }),
      enabled,
      staleTime: 30 * 60_000,
      retry: 1,
    })),
    combine: combineBatches,
  });

  const completed = useMemo(() => list.map((card) => byId.get(card.id) || card), [list, byId]);
  return { cards: completed, loading };
}
