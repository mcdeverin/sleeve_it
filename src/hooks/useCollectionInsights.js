import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/lib/AuthContext";
import { CARD_LOOKUP_BATCH } from "@/lib/catalog-client";
import { getCollectionInsights } from "@/lib/server-fns";

function merge(results) {
  const out = { rule: null, cards: {}, sets: {}, partial: false };
  for (const result of results) {
    if (!result) continue;
    out.rule = out.rule || result.rule;
    Object.assign(out.cards, result.cards);
    Object.assign(out.sets, result.sets);
    out.partial = out.partial || result.partial;
  }
  return out;
}

/**
 * What the signed-in collector owns, wants and still needs for a list of
 * catalogue cards. Read-only. The query key starts with "inventory", so saving
 * or editing items refreshes it.
 */
export function useCollectionInsights(cards) {
  const { user } = useAuth();
  const fetchInsights = useServerFn(getCollectionInsights);
  const unique = [...new Map((cards || []).filter((card) => card?.id).map((card) => [card.id, card])).values()];
  const ids = unique.map((card) => card.id).sort();

  return useQuery({
    queryKey: ["inventory", "insights", user?.id, ids],
    enabled: Boolean(user?.id) && ids.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    retry: 1,
    queryFn: async () => {
      const payload = unique.map((card) => ({ id: card.id, setId: card.set?.id || null, name: card.name || null }));
      const batches = [];
      for (let index = 0; index < payload.length; index += CARD_LOOKUP_BATCH) {
        batches.push(payload.slice(index, index + CARD_LOOKUP_BATCH));
      }
      return merge(await Promise.all(batches.map((batch) => fetchInsights({ data: { cards: batch } }))));
    },
  });
}
