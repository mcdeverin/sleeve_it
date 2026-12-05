import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeftRight, Archive, ChevronDown, Heart, Layers, Loader2, Tag, Trophy } from "lucide-react";
import { completionRuleLabel } from "@/lib/collection-rules";
import { cardPrice, priceSourceLabel } from "@/lib/catalog-client";
import { formatDate } from "@/lib/format";
import { useMoney } from "@/lib/MoneyContext";
import { compareAsking } from "@/lib/scan-insights";
import { cn } from "@/lib/utils";

const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

function Row({ icon: Icon, tone = "text-ink-soft", title, children }) {
  return (
    <div className="flex gap-2.5">
      <Icon className={cn("mt-[2px] h-3.5 w-3.5 shrink-0", tone)} strokeWidth={2} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-[12.5px] font-semibold leading-snug text-ink">{title}</p>
        {children ? <div className="mt-0.5 text-[11.5px] leading-relaxed text-ink-soft">{children}</div> : null}
      </div>
    </div>
  );
}

function breakdownText(owned) {
  const parts = owned.groups.map((group) => (group.count > 1 ? `${group.count}× ${group.label}` : group.label));
  return parts.join(" · ");
}

function Copies({ copies, onMark, busyCopyId }) {
  return (
    <ul className="mt-2 space-y-1.5">
      {copies.map((copy) => {
        const trading = copy.status === "for_trade";
        const canToggle = copy.status === "owned" || trading;
        return (
          <li key={copy.id} className="flex items-center justify-between gap-2 rounded-xl bg-[var(--track)] px-2.5 py-1.5">
            <span className="min-w-0 truncate text-[11.5px] text-ink">
              {copy.quantity > 1 ? `${copy.quantity}× ` : ""}
              {copy.label}
              {copy.status === "for_sale" ? " · for sale" : trading ? " · for trade" : ""}
            </span>
            {canToggle ? (
              <button
                type="button"
                onClick={() => onMark(copy.id, trading ? "owned" : "for_trade")}
                disabled={busyCopyId === copy.id}
                className="focus-ring inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold text-ink-soft hover:text-ink disabled:opacity-50"
              >
                {busyCopyId === copy.id ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> : null}
                {trading ? "Keep" : "Mark for trade"}
              </button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** Asking price against the market reference. Changes nothing in the collection. */
export function AskingPrice({ detection, onChange }) {
  const money = useMoney();
  const inputRef = useRef(null);
  const [open, setOpen] = useState(detection.askingUsd != null);
  const shown = (usd) => (usd != null ? String(Math.round(money.fromUsd(usd) * 100) / 100) : "");
  const [text, setText] = useState(() => shown(detection.askingUsd));
  // A saved price is re-shown in the collector's currency once rates arrive,
  // but never rewritten while they are typing.
  useEffect(() => {
    if (document.activeElement !== inputRef.current) setText(shown(detection.askingUsd));
  }, [money.currency, money.ratesDate]);
  const graded = detection.kind === "graded_card";
  const price = detection.card && !graded ? cardPrice(detection.card) : null;
  const comparison = compareAsking(detection.askingUsd, price?.market);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="focus-ring inline-flex min-h-[32px] items-center gap-1.5 rounded-full text-[11.5px] font-semibold text-ink-soft hover:text-ink"
      >
        <Tag className="h-3.5 w-3.5" aria-hidden="true" /> Compare an asking price
      </button>
    );
  }

  return (
    <div className="rounded-2xl border border-[var(--line)] p-2.5">
      <label className="flex items-center gap-2">
        <span className="text-[11.5px] font-semibold text-ink">Asking price</span>
        <span className="relative flex-1">
          <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-ink-muted">
            {money.currency}
          </span>
          <input
            ref={inputRef}
            inputMode="decimal"
            value={text}
            onChange={(event) => {
              const value = event.target.value.replace(/[^0-9.,]/g, "").replace(",", ".");
              setText(value);
              const usd = value ? money.toUsd(value) : null;
              onChange({ askingUsd: usd && usd > 0 ? usd : null });
            }}
            placeholder="0.00"
            aria-label={`Asking price in ${money.currency}`}
            className="focus-ring h-9 w-full rounded-xl border border-[var(--line-strong)] bg-transparent pl-12 pr-2 text-[13px] text-ink placeholder:text-ink-muted"
          />
        </span>
      </label>
      <div className="mt-2 text-[11.5px] leading-relaxed" aria-live="polite">
        {graded ? (
          <p className="text-ink-soft">
            There is no graded price reference, so a slab's asking price can't be compared with the raw card market.
          </p>
        ) : !price ? (
          <p className="text-ink-soft">No market price is published for this card, so there is nothing to compare with.</p>
        ) : comparison ? (
          <>
            <p
              className={cn(
                "font-semibold",
                comparison.verdict === "below" ? "text-positive" : comparison.verdict === "above" ? "text-negative" : "text-ink"
              )}
            >
              {comparison.verdict === "at"
                ? "About the market price"
                : `${money.format(Math.abs(comparison.diff))} ${comparison.verdict} market (${Math.abs(
                    Math.round(comparison.pct)
                  )}%)`}
            </p>
            <p className="text-ink-muted">
              Compared with {money.formatPrice(price)} · {priceSourceLabel(price)}
              {price.updatedAt ? `, updated ${formatDate(price.updatedAt, { month: "short", day: "numeric", year: undefined })}` : ""}
              {detection.quantity > 1 ? " · per card" : ""}
            </p>
          </>
        ) : (
          <p className="text-ink-muted">Enter the price on the tag to compare it with {money.formatPrice(price)} at market.</p>
        )}
      </div>
    </div>
  );
}

/**
 * What one scanned card means for this collector: ownership, set progress,
 * wishlist, trade and storage. Sections without data are not shown.
 */
export default function ScanInsights({ detection, insight, state, mode, onRetry, onMarkCopy, busyCopyId }) {
  const [copiesOpen, setCopiesOpen] = useState(false);

  if (state === "loading") {
    return (
      <div className="space-y-2" aria-busy="true" aria-label="Checking your collection">
        <div className="h-3 w-40 animate-pulse rounded-full bg-[var(--line)]" />
        <div className="h-3 w-56 animate-pulse rounded-full bg-[var(--line)]" />
      </div>
    );
  }
  if (state === "error") {
    return (
      <p className="text-[11.5px] text-ink-soft">
        Your collection could not be checked just now.{" "}
        <button type="button" onClick={onRetry} className="focus-ring font-semibold text-ink underline underline-offset-2">
          Try again
        </button>
      </p>
    );
  }
  if (!insight) return null;

  const { info, set, isNew, earlier, sameVariantCount, completesSet } = insight;
  const owned = info.owned;
  const wishes = info.wishlist || [];
  const duplicateCount = owned.count + earlier;
  const willAdd = mode === "add" && detection.saveAs !== "wishlist";

  return (
    <div className="space-y-2.5">
      {/* Ownership */}
      {owned.count > 0 ? (
        <Row icon={Layers} tone="text-ink" title={`Already owned · ${plural(owned.count, "copy", "copies")}`}>
          <p>{breakdownText(owned)}</p>
          {sameVariantCount != null && sameVariantCount !== owned.count ? (
            <p>
              {sameVariantCount} of them match{" "}
              {[detection.finish && detection.finish.replace("_", " "), detection.language, detection.edition]
                .filter(Boolean)
                .join(", ")}
              .
            </p>
          ) : null}
          <Link
            to="/collection"
            search={{ q: detection.card.name }}
            className="focus-ring mt-0.5 inline-block font-semibold text-ink underline-offset-2 hover:underline"
          >
            View in collection
          </Link>
        </Row>
      ) : earlier > 0 ? (
        <Row icon={Layers} title="Also earlier in this scan" />
      ) : (
        <Row icon={Layers} title="Not in your collection">
          {info.otherPrints > 0 ? (
            <p>You have {plural(info.otherPrints, "other print")} of {detection.card.name}.</p>
          ) : null}
        </Row>
      )}

      {/* Set progress */}
      {completesSet ? (
        <Row
          icon={Trophy}
          tone="text-positive"
          title={completesSet.withOthers ? `Completes ${completesSet.name} with this scan` : `The last card you need for ${completesSet.name}`}
        >
          <p>{completionRuleLabel(set?.rule || set?.progress?.rule)} rule</p>
        </Row>
      ) : set?.progress ? (
        set.counts ? (
          <Row
            icon={Archive}
            title={
              set.missing
                ? set.collecting
                  ? `Missing from your ${set.name} set`
                  : `Your first card from ${set.name}`
                : `Part of your ${set.name} set`
            }
          >
            <p>
              {set.progress.owned} of {set.progress.total} · {set.progress.pct}% ·{" "}
              {set.progress.missing ? `${set.progress.missing} missing` : "complete"} ·{" "}
              {completionRuleLabel(set.progress.rule)} rule
            </p>
            <Link
              to="/sets/$setId"
              params={{ setId: set.id }}
              className="focus-ring mt-0.5 inline-block font-semibold text-ink underline-offset-2 hover:underline"
            >
              View set
            </Link>
          </Row>
        ) : (
          <Row icon={Archive} title={`Outside the ${set.name} main set`}>
            <p>Numbered past the printed total, so your Main set rule doesn't count it.</p>
          </Row>
        )
      ) : null}

      {/* Wishlist */}
      {wishes.length ? (
        <Row icon={Heart} tone="text-ink" title="On your wishlist">
          {wishes.map((wish) => {
            const parts = [
              wish.quantity > 1 ? `Want ${wish.quantity}` : null,
              wish.variant,
              wish.condition,
              wish.targetPrice != null ? <WishPrice key="price" usd={wish.targetPrice} /> : null,
            ].filter(Boolean);
            return parts.length ? (
              <p key={wish.id}>
                {parts.map((part, index) => (
                  <span key={index}>
                    {index ? " · " : ""}
                    {part}
                  </span>
                ))}
              </p>
            ) : null;
          })}
        </Row>
      ) : null}

      {/* Trade */}
      {!isNew && owned.count > 0 ? (
        <Row
          icon={ArrowLeftRight}
          title={
            willAdd
              ? `Duplicate · you'd have ${duplicateCount + Math.max(1, detection.quantity || 1)}`
              : mode === "lookup"
                ? "Another copy would be a duplicate"
                : "You already hold this card"
          }
        >
          {owned.forTrade || owned.forSale ? (
            <p>
              {[owned.forTrade ? `${owned.forTrade} on your trade list` : null, owned.forSale ? `${owned.forSale} for sale` : null]
                .filter(Boolean)
                .join(" · ")}
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => setCopiesOpen((value) => !value)}
            aria-expanded={copiesOpen}
            className="focus-ring mt-0.5 inline-flex min-h-[28px] items-center gap-1 font-semibold text-ink"
          >
            Manage trade copies
            <ChevronDown className={cn("h-3 w-3 transition-transform", copiesOpen && "rotate-180")} aria-hidden="true" />
          </button>
          {copiesOpen ? <Copies copies={info.copies} onMark={onMarkCopy} busyCopyId={busyCopyId} /> : null}
        </Row>
      ) : null}

      {/* Storage */}
      {info.storage?.length ? <Row icon={Archive} title={`Stored in ${info.storage.join(", ")}`} /> : null}
    </div>
  );
}

function WishPrice({ usd }) {
  const money = useMoney();
  return <>up to {money.format(usd)}</>;
}
