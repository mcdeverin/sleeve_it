import { Link } from "@tanstack/react-router";
import { Box, Check, ScanLine } from "lucide-react";
import CardArt from "@/components/common/CardArt";
import { useMoney } from "@/lib/MoneyContext";
import { cn } from "@/lib/utils";

export default function ItemTile({ item, onSelect, selected = false, minimal = false }) {
  const money = useMoney();
  const price = item.personal_value != null ? item.personal_value : item.market_value;
  const value = price != null ? money.format(price * (item.quantity || 1)) : null;
  const isSealed = item.object_type === "sealed_product";

  const body = (
    <>
      <div className="relative">
        {item.image_url ? (
          <CardArt
            src={item.image_url}
            alt={item.title}
            ratio={isSealed ? "aspect-square" : "aspect-[5/7]"}
            className="transition-transform duration-300 group-hover:-translate-y-0.5"
          />
        ) : (
          <div
            className={cn(
              "flex items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--canvas-deep)] text-ink-muted",
              isSealed ? "aspect-square" : "aspect-[5/7]"
            )}
          >
            {isSealed ? (
              <Box className="h-7 w-7" strokeWidth={1.4} />
            ) : (
              <ScanLine className="h-7 w-7" strokeWidth={1.4} />
            )}
          </div>
        )}
        {item.quantity > 1 ? (
          <span className="absolute right-1.5 top-1.5 rounded-full bg-brand-deep/90 px-1.5 py-0.5 text-[10px] font-bold text-white">
            ×{item.quantity}
          </span>
        ) : null}
        {onSelect && selected ? (
          <span className="absolute left-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-brand-deep text-white">
            <Check className="h-3 w-3" strokeWidth={2.6} />
          </span>
        ) : null}
      </div>
      <div className="mt-2 px-0.5">
        <p className="truncate text-[12.5px] font-semibold text-ink">{item.title}</p>
        {minimal ? (
          <p className="mt-0.5 truncate text-[11px] text-ink-muted">
            {item.card_number || (isSealed ? "Sealed" : "Custom")}
          </p>
        ) : (
          <>
            <p className="mt-0.5 truncate text-[11px] text-ink-muted">
              {item.set_name || (isSealed ? "Sealed product" : "Custom item")}
              {item.card_number ? ` · ${item.card_number}` : ""}
            </p>
            <p className={cn("mt-1 text-[11.5px] font-semibold", value ? "text-ink-soft" : "text-ink-muted")}>
              {value || "Unpriced"}
            </p>
          </>
        )}
      </div>
    </>
  );

  if (onSelect) {
    return (
      <div
        role="button"
        tabIndex={0}
        aria-pressed={selected}
        onClick={onSelect}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onSelect();
          }
        }}
        className={cn(
          "focus-ring group block cursor-pointer rounded-2xl",
          selected && "ring-2 ring-brand ring-offset-2 ring-offset-[var(--canvas)]"
        )}
      >
        {body}
      </div>
    );
  }

  return (
    <Link to="/items/$itemId" params={{ itemId: item.id }} className="focus-ring group block rounded-2xl">
      {body}
    </Link>
  );
}