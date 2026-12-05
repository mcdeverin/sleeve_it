import { useMoney } from "@/lib/MoneyContext";
import { cn } from "@/lib/utils";

/**
 * A value, or the word Unpriced. Never renders $0 for missing data. `value` is
 * in `currency` (US dollars by default) and is shown in the collector's currency.
 */
export default function PriceTag({ value, currency = "USD", source, className, size = "md", muted = false }) {
  const money = useMoney();
  const formatted = money.formatFrom(value, currency);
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