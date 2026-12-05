import { useState } from "react";
import { AlertTriangle, ChevronDown, Search, Trash2 } from "lucide-react";
import CardArt from "@/components/common/CardArt";
import GlassButton from "@/components/glass/GlassButton";
import { CONDITIONS, FINISHES } from "@/lib/format";
import { cardPrice, priceSourceLabel } from "@/lib/catalog-client";
import { useMoney } from "@/lib/MoneyContext";
import { cn } from "@/lib/utils";

const QUALITY = {
  matched: { label: "Matched", tone: "bg-positive/12 text-positive" },
  needs_review: { label: "Needs review", tone: "bg-warning/15 text-warning" },
  unidentified: { label: "Unidentified", tone: "bg-negative/12 text-negative" },
};

export default function ScanReviewCard({ detection, onChange, onRemove, onSearch }) {
  const money = useMoney();
  const [expanded, setExpanded] = useState(false);
  const quality = QUALITY[detection.quality] || QUALITY.unidentified;
  const price = detection.card ? cardPrice(detection.card) : null;
  const title =
    detection.card?.title ||
    detection.card?.name ||
    detection.extracted?.card_name ||
    detection.extracted?.product_name ||
    "Unidentified object";

  return (
    <div className="rounded-[22px] border border-[var(--line)] bg-[var(--glass)] p-3 backdrop-blur-xl">
      <div className="flex gap-3">
        <CardArt
          src={detection.card?.images?.small || detection.preview}
          alt={title}
          ratio="aspect-[5/7]"
          className="w-[58px] shrink-0"
          rounded="rounded-lg"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-semibold text-ink">{title}</p>
              <p className="mt-0.5 truncate text-[11.5px] text-ink-muted">
                {detection.card
                  ? `${detection.card.set?.name || "Unknown set"}${detection.card.number ? ` · ${detection.card.number}` : ""}`
                  : detection.kind === "sealed_product"
                    ? "Sealed product · not in catalogue"
                    : "No catalogue match"}
              </p>
            </div>
            <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold", quality.tone)}>
              {quality.label}
            </span>
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              {price ? (
                <>
                  <p className="text-[12.5px] font-semibold text-ink">{money.formatPrice(price)}</p>
                  <p className="truncate text-[10px] text-ink-muted">{priceSourceLabel(price)}</p>
                </>
              ) : (
                <p className="text-[11.5px] text-ink-muted">Unpriced</p>
              )}
            </div>
            <div className="flex items-center gap-1">
              <GlassButton size="icon-sm" variant="ghost" onClick={onSearch} aria-label="Choose a different match">
                <Search className="h-4 w-4" />
              </GlassButton>
              <GlassButton size="icon-sm" variant="ghost" onClick={onRemove} aria-label="Remove detection">
                <Trash2 className="h-4 w-4" />
              </GlassButton>
            </div>
          </div>

          <div className="mt-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-ink-muted">Qty</span>
              <div className="flex items-center gap-1 rounded-full border border-[var(--line-strong)] px-1">
                <button
                  type="button"
                  className="focus-ring px-1.5 text-ink-soft"
                  onClick={() => onChange({ quantity: Math.max(1, (detection.quantity || 1) - 1) })}
                  aria-label="Decrease quantity"
                >
                  −
                </button>
                <span className="w-5 text-center text-[12px] font-semibold text-ink">{detection.quantity || 1}</span>
                <button
                  type="button"
                  className="focus-ring px-1.5 text-ink-soft"
                  onClick={() => onChange({ quantity: (detection.quantity || 1) + 1 })}
                  aria-label="Increase quantity"
                >
                  +
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setExpanded((value) => !value)}
              className="focus-ring inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold text-ink-soft hover:text-ink"
            >
              {expanded ? "Less" : "Edit details"}
              <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", expanded && "rotate-180")} />
            </button>
          </div>
        </div>
      </div>

      {detection.quality === "needs_review" ? (
        <p className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-warning/10 px-2.5 py-2 text-[11px] leading-relaxed text-warning">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
          {detection.candidates?.length > 1
            ? "More than one card fits this photo. Confirm the exact print, or choose another match."
            : "Some fields could not be read. Confirm before saving."}
        </p>
      ) : null}

      {expanded ? (
        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--line)] pt-3">
          <label className="block">
            <span className="eyebrow mb-1 block">Condition</span>
            <select
              value={detection.condition}
              onChange={(event) => onChange({ condition: event.target.value })}
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-1.5 text-[12px] text-ink"
            >
              {CONDITIONS.map((condition) => (
                <option key={condition.value} value={condition.value}>
                  {condition.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="eyebrow mb-1 block">Finish</span>
            <select
              value={detection.finish || ""}
              onChange={(event) => onChange({ finish: event.target.value })}
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-1.5 text-[12px] text-ink"
            >
              <option value="">Not set</option>
              {FINISHES.map((finish) => (
                <option key={finish.value} value={finish.value}>
                  {finish.label}
                </option>
              ))}
            </select>
          </label>
          <label className="col-span-2 block">
            <span className="eyebrow mb-1 block">Note</span>
            <input
              value={detection.notes || ""}
              onChange={(event) => onChange({ notes: event.target.value })}
              placeholder="Anything you want to remember about this copy"
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-1.5 text-[12px] text-ink placeholder:text-ink-muted"
            />
          </label>
        </div>
      ) : null}
    </div>
  );
}