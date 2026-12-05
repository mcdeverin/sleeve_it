import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import CardArt from "@/components/common/CardArt";
import { cardPrice, priceSourceLabel } from "@/lib/catalog-client";
import { useMoney } from "@/lib/MoneyContext";

export default function CardTile({ card, owned = false }) {
  const money = useMoney();
  const price = cardPrice(card);
  return (
    <Link
      to="/cards/$cardId"
      params={{ cardId: card.id }}
      className="focus-ring group block rounded-2xl"
    >
      <div className="relative">
        <CardArt
          src={card.images?.small}
          alt={card.name}
          className="transition-transform duration-300 group-hover:-translate-y-0.5"
        />
        {owned ? (
          <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-brand-deep text-white shadow-sm">
            <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
            <span className="sr-only">In your collection</span>
          </span>
        ) : null}
      </div>
      <div className="mt-2 px-0.5">
        <p className="truncate text-[12.5px] font-semibold text-ink">{card.name}</p>
        <p className="mt-0.5 truncate text-[11px] text-ink-muted">
          {card.set?.name}
          {card.number ? ` · ${card.number}` : ""}
        </p>
        <p className={`mt-1 text-[11.5px] font-semibold ${price ? "text-ink-soft" : "text-ink-muted"}`}>
          {money.formatPrice(price) || "Unpriced"}
        </p>
      </div>
    </Link>
  );
}