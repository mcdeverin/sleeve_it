import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, Check, ChevronDown, Heart, Loader2, Plus, Receipt, Search, Trash2 } from "lucide-react";
import CardArt from "@/components/common/CardArt";
import GlassButton from "@/components/glass/GlassButton";
import ScanInsights, { AskingPrice } from "@/components/scan/ScanInsights";
import { CONDITIONS, FINISHES, formatDate } from "@/lib/format";
import { cardPrice, priceSourceLabel } from "@/lib/catalog-client";
import { useMoney } from "@/lib/MoneyContext";
import { REVIEW_REASONS, isSaveable, needsConfirmation } from "@/lib/scan-rules";
import { cn } from "@/lib/utils";

const QUALITY = {
  matched: { label: "Matched", tone: "bg-positive/12 text-positive" },
  needs_review: { label: "Check match", tone: "bg-warning/15 text-warning" },
  unidentified: { label: "Unidentified", tone: "bg-negative/12 text-negative" },
};

const GRADERS = ["PSA", "BGS", "CGC", "SGC", "TAG", "ACE", "Other"];

function Field({ label, children, className }) {
  return (
    <label className={cn("block", className)}>
      <span className="eyebrow mb-1 block">{label}</span>
      {children}
    </label>
  );
}

const inputClass =
  "focus-ring h-9 w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 text-[12.5px] text-ink placeholder:text-ink-muted";

function Details({ detection, onChange }) {
  const isCard = detection.kind === "raw_card" || detection.kind === "graded_card";
  const graded = detection.kind === "graded_card";
  return (
    <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--line)] pt-3">
      {!detection.card ? (
        <Field label="Name" className="col-span-2">
          <input
            value={detection.title || ""}
            onChange={(event) => onChange({ title: event.target.value })}
            placeholder="What is this item?"
            className={inputClass}
          />
        </Field>
      ) : null}
      {isCard ? (
        <Field label="Type">
          <select
            value={detection.kind}
            onChange={(event) => onChange({ kind: event.target.value })}
            className={inputClass}
          >
            <option value="raw_card">Raw card</option>
            <option value="graded_card">Graded slab</option>
          </select>
        </Field>
      ) : null}
      {graded ? (
        <>
          <Field label="Grader">
            <select
              value={detection.grading_company || ""}
              onChange={(event) => onChange({ grading_company: event.target.value })}
              className={inputClass}
            >
              <option value="">Not set</option>
              {GRADERS.map((grader) => (
                <option key={grader} value={grader}>
                  {grader}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Grade">
            <input
              value={detection.grade || ""}
              onChange={(event) => onChange({ grade: event.target.value.slice(0, 12) })}
              placeholder="e.g. 9"
              className={inputClass}
            />
          </Field>
          <Field label="Cert number">
            <input
              value={detection.cert_number || ""}
              onChange={(event) => onChange({ cert_number: event.target.value.slice(0, 40) })}
              placeholder="From the label"
              className={inputClass}
            />
          </Field>
        </>
      ) : (
        <Field label="Condition">
          <select
            value={detection.condition}
            onChange={(event) => onChange({ condition: event.target.value })}
            className={inputClass}
          >
            {CONDITIONS.map((condition) => (
              <option key={condition.value} value={condition.value}>
                {condition.label}
              </option>
            ))}
          </select>
        </Field>
      )}
      {isCard ? (
        <>
          <Field label="Finish">
            <select
              value={detection.finish || ""}
              onChange={(event) => onChange({ finish: event.target.value })}
              className={inputClass}
            >
              <option value="">Not set</option>
              {FINISHES.map((finish) => (
                <option key={finish.value} value={finish.value}>
                  {finish.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Language">
            <input
              value={detection.language || ""}
              onChange={(event) => onChange({ language: event.target.value.slice(0, 30) })}
              placeholder="English"
              className={inputClass}
            />
          </Field>
        </>
      ) : null}
      <Field label="Note" className="col-span-2">
        <input
          value={detection.notes || ""}
          onChange={(event) => onChange({ notes: event.target.value })}
          placeholder="Anything to remember about this copy"
          className={inputClass}
        />
      </Field>
    </div>
  );
}

function Stepper({ value, onChange }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[11px] text-ink-muted">Qty</span>
      <div className="flex items-center rounded-full border border-[var(--line-strong)]">
        <button
          type="button"
          className="focus-ring h-8 w-8 rounded-full text-ink-soft"
          onClick={() => onChange(Math.max(1, value - 1))}
          aria-label="Decrease quantity"
        >
          −
        </button>
        <span className="w-5 text-center text-[12px] font-semibold text-ink" aria-live="polite">
          {value}
        </span>
        <button
          type="button"
          className="focus-ring h-8 w-8 rounded-full text-ink-soft"
          onClick={() => onChange(Math.min(99, value + 1))}
          aria-label="Increase quantity"
        >
          +
        </button>
      </div>
    </div>
  );
}

/**
 * One scanned object: identity and market reference first, then what it means
 * for the collector, then actions. In "lookup" mode nothing is saved unless the
 * collector taps an add action; in "add" mode the item joins the batch save.
 */
export default function ScanReviewCard({
  detection,
  mode,
  insight,
  insightState,
  onChange,
  onRemove,
  onSearch,
  onSaveNow,
  savingNow,
  onRetryInsights,
  onMarkCopy,
  busyCopyId,
}) {
  const money = useMoney();
  const [expanded, setExpanded] = useState(!detection.card && detection.kind !== "receipt");
  const quantity = Math.max(1, detection.quantity || 1);

  if (detection.kind === "receipt") {
    return (
      <div className="rounded-[22px] border border-[var(--line)] bg-[var(--glass)] p-3 backdrop-blur-xl">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--track)] text-ink-soft">
            <Receipt className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-semibold text-ink">Receipt</p>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-soft">
              Receipts are not added to your collection. Photograph the cards or products themselves to add them.
            </p>
          </div>
          <GlassButton size="icon-sm" variant="ghost" onClick={onRemove} aria-label="Dismiss receipt">
            <Trash2 className="h-4 w-4" />
          </GlassButton>
        </div>
      </div>
    );
  }

  const quality = QUALITY[detection.quality] || QUALITY.unidentified;
  const graded = detection.kind === "graded_card";
  const price = detection.card ? cardPrice(detection.card) : null;
  const title =
    detection.card?.name ||
    detection.title ||
    detection.extracted?.card_name ||
    detection.extracted?.product_name ||
    "Unidentified object";
  const mustConfirm = needsConfirmation(detection);
  const saveable = isSaveable(detection);
  const showInsights = Boolean(detection.card);
  // A second wishlist row for the same print would only duplicate the first.
  const alreadyWished = Boolean(insight?.info?.wishlist?.length);
  const gradeLine = graded
    ? [detection.grading_company, detection.grade].filter(Boolean).join(" ") || "Graded slab"
    : null;

  return (
    <article
      aria-label={title}
      className="rounded-[22px] border border-[var(--line)] bg-[var(--glass)] p-3 backdrop-blur-xl"
    >
      {/* 1. Identity and market reference */}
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
              <h3 className="truncate text-[14px] font-semibold text-ink">{title}</h3>
              <p className="mt-0.5 truncate text-[11.5px] text-ink-muted">
                {detection.card
                  ? `${detection.card.set?.name || "Unknown set"}${detection.card.number ? ` · ${detection.card.number}` : ""}${
                      detection.card.rarity ? ` · ${detection.card.rarity}` : ""
                    }`
                  : detection.kind === "sealed_product"
                    ? "Sealed product · not in the card catalogue"
                    : "No catalogue match"}
              </p>
              {gradeLine ? (
                <p className="mt-0.5 truncate text-[11.5px] font-semibold text-ink">
                  {gradeLine}
                  {detection.cert_number ? ` · cert ${detection.cert_number}` : ""}
                </p>
              ) : null}
            </div>
            <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold", quality.tone)}>
              {detection.confirmed && detection.quality !== "matched" ? "Confirmed" : quality.label}
            </span>
          </div>
          <div className="mt-1.5">
            {price ? (
              <>
                <p className="text-[13px] font-semibold text-ink">
                  {money.formatPrice(price)}
                  {graded ? <span className="ml-1 text-[10.5px] font-medium text-ink-muted">raw card market</span> : null}
                </p>
                <p className="truncate text-[10.5px] text-ink-muted">
                  {priceSourceLabel(price)}
                  {price.updatedAt ? ` · ${formatDate(price.updatedAt, { year: undefined })}` : ""}
                </p>
              </>
            ) : detection.card ? (
              <p className="text-[11.5px] text-ink-muted">No market price published</p>
            ) : null}
          </div>
        </div>
      </div>

      {/* Uncertain identification */}
      {mustConfirm ? (
        <div className="mt-2.5 rounded-xl bg-warning/10 px-2.5 py-2">
          <p className="flex items-start gap-1.5 text-[11.5px] leading-relaxed text-warning">
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
            {REVIEW_REASONS[detection.reason] ||
              (detection.card ? REVIEW_REASONS.low_confidence : REVIEW_REASONS.unidentified)}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <GlassButton
              size="sm"
              variant="glass"
              onClick={() => onChange({ confirmed: true })}
              disabled={!saveable}
              title={saveable ? undefined : "Choose the card or name the item first"}
            >
              <Check className="h-3.5 w-3.5" /> {detection.card ? "This is the right card" : "Looks right"}
            </GlassButton>
            {detection.kind !== "sealed_product" ? (
              <GlassButton size="sm" variant="ghost" onClick={onSearch}>
                <Search className="h-3.5 w-3.5" /> Choose another
              </GlassButton>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* 2–6. Collection intelligence */}
      {showInsights ? (
        <div className="mt-3 border-t border-[var(--line)] pt-3">
          {mustConfirm ? (
            <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-muted">If this is the right card</p>
          ) : null}
          <ScanInsights
            detection={detection}
            insight={insight}
            state={insightState}
            mode={mode}
            onRetry={onRetryInsights}
            onMarkCopy={onMarkCopy}
            busyCopyId={busyCopyId}
          />
          <div className="mt-2.5">
            <AskingPrice key={detection.card.id} detection={detection} onChange={onChange} />
          </div>
        </div>
      ) : null}

      {/* 7. Actions */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-2.5">
        {mode === "lookup" ? (
          detection.savedItemId ? (
            <p className="flex items-center gap-1.5 text-[12px] font-semibold text-positive">
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              {detection.savedStatus === "wishlist" ? "Added to your wishlist" : "Added to your collection"}
              <Link to="/items/$itemId" params={{ itemId: detection.savedItemId }} className="focus-ring ml-1 text-ink underline underline-offset-2">
                Open
              </Link>
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              <GlassButton size="sm" onClick={() => onSaveNow("owned")} disabled={!saveable || mustConfirm || Boolean(savingNow)}>
                {savingNow === "owned" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                Add to collection
              </GlassButton>
              {detection.card ? (
                <GlassButton
                  size="sm"
                  variant="glass"
                  onClick={() => onSaveNow("wishlist")}
                  disabled={mustConfirm || alreadyWished || Boolean(savingNow)}
                >
                  {savingNow === "wishlist" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Heart className="h-3.5 w-3.5" />}
                  {alreadyWished ? "On wishlist" : "Wishlist"}
                </GlassButton>
              ) : null}
            </div>
          )
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {detection.card ? (
              <div role="radiogroup" aria-label="Save as" className="flex rounded-full bg-[var(--track)] p-0.5">
                {[
                  { value: "owned", label: "Collection" },
                  { value: "wishlist", label: "Wishlist" },
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={detection.saveAs === option.value}
                    onClick={() => onChange({ saveAs: option.value })}
                    disabled={option.value === "wishlist" && alreadyWished && detection.saveAs !== "wishlist"}
                    title={option.value === "wishlist" && alreadyWished ? "Already on your wishlist" : undefined}
                    className={cn(
                      "focus-ring min-h-[32px] rounded-full px-3 text-[11.5px] font-semibold transition-colors disabled:opacity-40",
                      detection.saveAs === option.value ? "bg-[var(--canvas)] text-ink shadow-sm" : "text-ink-soft"
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            ) : null}
            <Stepper value={quantity} onChange={(value) => onChange({ quantity: value })} />
          </div>
        )}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            aria-expanded={expanded}
            className="focus-ring inline-flex min-h-[36px] items-center gap-1 rounded-full px-2 text-[11px] font-semibold text-ink-soft hover:text-ink"
          >
            Details
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", expanded && "rotate-180")} aria-hidden="true" />
          </button>
          {detection.kind !== "sealed_product" ? (
            <GlassButton size="icon-sm" variant="ghost" onClick={onSearch} aria-label="Correct the identification">
              <Search className="h-4 w-4" />
            </GlassButton>
          ) : null}
          <GlassButton size="icon-sm" variant="ghost" onClick={onRemove} aria-label={`Remove ${title} from this scan`}>
            <Trash2 className="h-4 w-4" />
          </GlassButton>
        </div>
      </div>

      {expanded ? <Details detection={detection} onChange={onChange} /> : null}
    </article>
  );
}
