import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import GlassBottomSheet from "@/components/glass/GlassBottomSheet";
import GlassSearchBar from "@/components/glass/GlassSearchBar";
import CardArt from "@/components/common/CardArt";
import { searchCatalogue } from "@/lib/server-fns";
import { cardPrice } from "@/lib/catalog-client";
import { useMoney } from "@/lib/MoneyContext";

export default function CandidatePicker({ open, onOpenChange, onPick, title = "Find the card", initialTerm = "" }) {
  const money = useMoney();
  const search = useServerFn(searchCatalogue);
  const [term, setTerm] = useState(initialTerm);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (open) {
      setTerm(initialTerm);
      setTouched(Boolean(initialTerm));
    }
  }, [open, initialTerm]);

  useEffect(() => {
    if (!open || !term || term.trim().length < 2) {
      setResults([]);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    const timer = setTimeout(async () => {
      try {
        const data = await search({ data: { term: term.trim(), pageSize: 24 } });
        if (!cancelled) setResults(data.cards || []);
      } catch (err) {
        if (!cancelled) setError(err?.message || "The catalogue could not be reached");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, term, search]);

  return (
    <GlassBottomSheet open={open} onOpenChange={onOpenChange} title={title} description="Search the Pokémon card catalogue.">
      <GlassSearchBar value={term} onChange={setTerm} placeholder="Card name or number" autoFocus />
      <div className="mt-4">
        {loading ? (
          <div className="flex items-center justify-center py-10 text-ink-muted">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : error ? (
          <p className="py-8 text-center text-[12.5px] text-negative">{error}</p>
        ) : !term || term.trim().length < 2 ? (
          <p className="py-8 text-center text-[12.5px] text-ink-muted">Type at least two characters.</p>
        ) : results.length === 0 && touched ? (
          <p className="py-8 text-center text-[12.5px] text-ink-muted">No catalogue match for “{term}”.</p>
        ) : results.length === 0 ? (
          <p className="py-8 text-center text-[12.5px] text-ink-muted">No catalogue match.</p>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {results.map((card) => {
              const price = cardPrice(card);
              return (
                <li key={card.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onPick(card);
                      onOpenChange(false);
                    }}
                    className="focus-ring flex w-full items-center gap-3 rounded-xl px-1 py-2.5 text-left hover:bg-[var(--line)]"
                  >
                    <CardArt src={card.images?.small} alt={card.name} ratio="aspect-[5/7]" className="w-10 shrink-0" rounded="rounded-md" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-ink">{card.name}</span>
                      <span className="block truncate text-[11.5px] text-ink-muted">
                        {card.set?.name} · {card.number} {card.rarity ? `· ${card.rarity}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-[11.5px] font-semibold text-ink-soft">
                      {money.formatPrice(price) || "Unpriced"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </GlassBottomSheet>
  );
}