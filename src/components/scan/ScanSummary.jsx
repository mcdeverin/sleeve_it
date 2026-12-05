import { Trophy } from "lucide-react";
import { completionRuleLabel } from "@/lib/collection-rules";
import { useMoney } from "@/lib/MoneyContext";
import { cn } from "@/lib/utils";

const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/**
 * The scan as a whole: what is new, what is a duplicate, and how set progress
 * would move. Every figure comes from the collector's records and catalogue
 * prices; unpriced items are counted, never estimated.
 */
export default function ScanSummary({ analysis, mode, partial }) {
  const money = useMoney();
  const { summary, sets } = analysis;
  if (!summary.cards) return null;

  const facts = [
    summary.newCards ? plural(summary.newCards, "new card") : null,
    summary.duplicates ? plural(summary.duplicates, "duplicate") : null,
    summary.wishlistHits ? `${summary.wishlistHits} on your wishlist` : null,
  ].filter(Boolean);

  return (
    <section
      aria-label="Scan summary"
      className="mb-3 rounded-[22px] border border-[var(--line)] bg-[var(--glass)] p-3.5 backdrop-blur-xl"
    >
      <p className="eyebrow">{mode === "lookup" ? "What this means for you" : "What this scan adds"}</p>
      {facts.length ? <p className="mt-1 text-[13.5px] font-semibold text-ink">{facts.join(" · ")}</p> : null}
      {summary.valueUsd > 0 ? (
        <p className="mt-0.5 text-[11.5px] text-ink-soft">
          {mode === "lookup" ? "Worth" : "Adds"} about {money.format(summary.valueUsd)} at market
          {summary.unpriced ? ` · ${plural(summary.unpriced, "card")} without a price` : ""}
          {summary.slabs ? ` · ${plural(summary.slabs, "graded slab")} not valued` : ""}
        </p>
      ) : null}

      {sets.length ? (
        <ul className="mt-2.5 space-y-2">
          {sets.map((set) => {
            const before = Math.round((set.before / set.total) * 100);
            const after = Math.round((set.after / set.total) * 100);
            return (
              <li key={set.id}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className={cn("flex min-w-0 items-center gap-1.5 text-[12px] font-semibold", set.completes ? "text-positive" : "text-ink")}>
                    {set.completes ? <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
                    <span className="truncate">{set.completes ? `Completes ${set.name}` : set.name}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-ink-soft">
                    {set.before} → {set.after} of {set.total}
                  </span>
                </div>
                <div
                  className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--track)]"
                  role="img"
                  aria-label={`${set.name}: ${set.before} of ${set.total} now, ${set.after} ${mode === "lookup" ? "if you add these" : "after saving"}. ${completionRuleLabel(set.rule)} rule.`}
                >
                  <div className="relative h-full">
                    <div className="absolute inset-y-0 left-0 rounded-full bg-ink-soft/40" style={{ width: `${after}%` }} />
                    <div className="absolute inset-y-0 left-0 rounded-full bg-brand-deep" style={{ width: `${before}%` }} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      {partial ? (
        <p className="mt-2 text-[10.5px] text-ink-muted">
          Your collection is very large, so some counts may be incomplete.
        </p>
      ) : null}
    </section>
  );
}
