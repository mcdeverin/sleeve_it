import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Loader2 } from "lucide-react";
import GlassSurface from "@/components/glass/GlassSurface";
import GlassButton from "@/components/glass/GlassButton";
import CardTile from "@/components/catalog/CardTile";
import EmptyState from "@/components/common/EmptyState";
import { getSetDetail } from "@/lib/server-fns";
import { useCompleteCards } from "@/hooks/useCompleteCards";
import { cardPrice } from "@/lib/catalog-client";
import { formatDate } from "@/lib/format";
import { useMoney } from "@/lib/MoneyContext";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useUserProfile } from "@/hooks/useInventory";
import { ownedCatalogIds } from "@/lib/inventory-client";
import {
  DEFAULT_COMPLETION_RULE,
  completionRuleLabel,
  countsTowardSet,
  isCompletionRule,
  setProgress,
} from "@/lib/collection-rules";
import { cn } from "@/lib/utils";

const EMPTY = new Set();

export const Route = createFileRoute("/_site/sets/$setId")({
  component: SetDetailPage,
});

function SetDetailPage() {
  const money = useMoney();
  const { setId } = Route.useParams();
  const { user, isAuthenticated } = useAuth();
  const { data: profile } = useUserProfile(isAuthenticated);
  const rule = isCompletionRule(profile?.set_completion_rule) ? profile.set_completion_rule : DEFAULT_COMPLETION_RULE;
  const getSet = useServerFn(getSetDetail);
  const [missingOnly, setMissingOnly] = useState(false);
  const [budget, setBudget] = useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["catalogue", "set", setId],
    queryFn: () => getSet({ data: { setId } }),
  });

  // Prints the collector actively holds from this checklist. Wishlist, sold,
  // traded, opened and archived records never count as owned.
  const checklistIds = useMemo(() => (data?.cards || []).map((card) => card.id), [data]);
  const { data: ownedIds = EMPTY } = useQuery({
    queryKey: ["inventory", "set", user?.id, setId],
    enabled: isAuthenticated && Boolean(user?.id) && checklistIds.length > 0,
    queryFn: () => ownedCatalogIds(base44, user.id, { catalog_id: { $in: checklistIds } }),
  });
  // The checklist loads first; prices fill in batch by batch.
  const { cards, loading: pricing } = useCompleteCards(data?.cards);

  const stats = useMemo(() => {
    const progress = setProgress({ set: data?.set, checklist: cards, ownedIds, rule });
    const missing = cards.filter((card) => countsTowardSet(card, data?.set, rule) && !ownedIds.has(card.id));
    const pricedMissing = missing.filter((card) => cardPrice(card));
    const missingCost = pricedMissing.reduce((sum, card) => sum + (cardPrice(card)?.market || 0), 0);
    return {
      missing,
      missingCost,
      pricedMissingCount: pricedMissing.length,
      pct: progress?.pct ?? 0,
      owned: progress?.owned ?? 0,
      total: progress?.total ?? cards.length,
    };
  }, [cards, ownedIds, rule, data]);

  const budgetPlan = useMemo(() => {
    // The budget is typed in the collector's currency; prices are in dollars.
    const amount = money.toUsd(budget);
    if (!amount || amount <= 0) return null;
    const affordable = [...stats.missing]
      .filter((card) => cardPrice(card)?.market != null)
      .sort((a, b) => cardPrice(a).market - cardPrice(b).market);
    const picked = [];
    let spent = 0;
    for (const card of affordable) {
      const value = cardPrice(card).market;
      if (spent + value <= amount) {
        picked.push({ card, value });
        spent += value;
      }
    }
    return { picked, spent, amount };
  }, [budget, stats.missing, money]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-[26px] bg-[var(--line)]" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="aspect-[5/7] animate-pulse rounded-xl bg-[var(--line)]" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data?.set) {
    return (
      <EmptyState
        title="Set unavailable"
        description={error?.message || "This set could not be loaded from the catalogue."}
        action={
          <GlassButton as={Link} to="/explore">
            Back to explore
          </GlassButton>
        }
      />
    );
  }

  const { set } = data;
  const visible = missingOnly
    ? cards.filter((card) => countsTowardSet(card, set, rule) && !ownedIds.has(card.id))
    : cards;

  return (
    <div className="animate-fade-up">
      <Link
        to="/explore"
        className="focus-ring mb-5 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-soft hover:text-ink"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Explore
      </Link>

      <GlassSurface className="p-6">
        <div className="flex items-start gap-4">
          {set.logo ? <img src={set.logo} alt="" className="h-14 w-auto max-w-[120px] object-contain" /> : null}
          <div className="min-w-0">
            <h1 className="text-[24px] font-semibold leading-tight text-ink">{set.name}</h1>
            <p className="mt-1 text-[12.5px] text-ink-soft">
              {set.series} · {formatDate(set.releaseDate) || "Unknown release"} · {set.total || cards.length} cards
            </p>
          </div>
        </div>

        {isAuthenticated ? (
          <div className="mt-5">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-semibold text-ink">{stats.pct}% complete</span>
              <span className="text-ink-muted">
                {stats.owned} of {stats.total} cards ·{" "}
                <Link to="/settings" className="focus-ring underline-offset-2 hover:underline">
                  {completionRuleLabel(rule)} rule
                </Link>
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--line)]">
              <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${stats.pct}%` }} />
            </div>
            <p className="mt-2 text-[11.5px] leading-relaxed text-ink-muted">
              {stats.missing.length === 0
                ? rule === "main_set"
                  ? "Every main set card is in your collection."
                  : "Every card in this set is in your collection."
                : `${stats.missing.length} missing. ${
                    pricing
                      ? "Loading market prices…"
                      : stats.pricedMissingCount
                      ? `Priced missing cards total ${money.format(stats.missingCost)} across ${stats.pricedMissingCount} cards${
                          stats.missing.length - stats.pricedMissingCount > 0
                            ? `; ${stats.missing.length - stats.pricedMissingCount} have no published price`
                            : ""
                        }.`
                      : "No published prices for the missing cards yet."
                  }`}
            </p>

            <div className="mt-4 rounded-2xl bg-[var(--canvas-deep)] p-4">
              <p className="eyebrow mb-2">Complete my set within a budget</p>
              <div className="flex gap-2">
                <input
                  type="number"
                  min="0"
                  value={budget}
                  onChange={(event) => setBudget(event.target.value)}
                  placeholder={`Budget (${money.currency})`}
                  className="w-28 rounded-xl border border-[var(--line-strong)] bg-transparent px-3 py-2 text-[13px] text-ink placeholder:text-ink-muted"
                />
                <p className="self-center text-[11.5px] text-ink-muted">
                  Buy the cheapest missing cards first, using market estimates.
                </p>
              </div>
              {budgetPlan && pricing ? (
                <p className="mt-3 flex items-center gap-2 text-[12px] text-ink-soft">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Waiting for market prices…
                </p>
              ) : budgetPlan ? (
                <div className="mt-3">
                  <p className="text-[12px] text-ink-soft">
                    {budgetPlan.picked.length} cards fit within {money.format(budgetPlan.amount)} ·{" "}
                    {money.format(budgetPlan.spent)} estimated spend
                  </p>
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {budgetPlan.picked.slice(0, 12).map((entry) => (
                      <li
                        key={entry.card.id}
                        className="rounded-full border border-[var(--line)] px-2 py-1 text-[11px] text-ink-soft"
                      >
                        {entry.card.name} · {money.format(entry.value)}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-[10.5px] leading-relaxed text-ink-muted">
                    Estimates only. Opening sealed product to chase these cards is not a substitute for
                    buying them, and never guarantees a specific card.
                  </p>
                </div>
              ) : null}
            </div>
          </div>
        ) : (
          <p className="mt-4 text-[12px] text-ink-soft">
            <Link to="/login" className="font-semibold text-ink underline decoration-[var(--line-strong)]">
              Sign in
            </Link>{" "}
            to track which cards in this set you already own.
          </p>
        )}
      </GlassSurface>

      <div className="mt-6 flex items-center justify-between">
        <h2 className="text-[15px] font-semibold text-ink">Checklist</h2>
        {isAuthenticated ? (
          <button
            type="button"
            onClick={() => setMissingOnly((value) => !value)}
            className={cn(
              "focus-ring rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition-colors",
              missingOnly
                ? "border-transparent bg-brand-deep text-white"
                : "border-[var(--line-strong)] text-ink-soft"
            )}
          >
            Missing only
          </button>
        ) : null}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {visible.map((card) => (
          <CardTile key={card.id} card={card} owned={ownedIds.has(card.id)} />
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="mt-6 text-center text-[12.5px] text-ink-soft">
          {missingOnly ? "Nothing missing from this set." : "No cards returned for this set."}
        </p>
      ) : null}

      {pricing ? (
        <p className="mt-6 flex items-center justify-center gap-2 text-[11.5px] text-ink-muted">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Loading market prices for this set…
        </p>
      ) : null}
    </div>
  );
}