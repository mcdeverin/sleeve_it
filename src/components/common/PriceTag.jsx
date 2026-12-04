import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * A value, or the word Unpriced. Never renders $0 for missing data.
 */
export default function PriceTag({ value, currency = "USD", source, className, size = "md", muted = false }) {
  const formatted = formatMoney(value, currency);
  const sizes = {
    sm: "text-[12px]",
    md: "text-[14px]",
    lg: "text-[22px]",
  };

  return (
    <div className={cn("min-w-0", className)}>
      <p
        className={cn(
          "font-semibold leading-none",
          sizes[size],
          formatted ? (muted ? "text-ink-soft" : "text-ink") : "text-ink-muted"
        )}
      >
        {formatted || "Unpriced"}
      </p>
      {source && formatted ? (
        <p className="mt-1 truncate text-[10.5px] text-ink-muted">{source}</p>
      ) : null}
    </div>
  );
}