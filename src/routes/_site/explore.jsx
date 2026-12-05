import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Box, Loader2, SearchX } from "lucide-react";
import GlassSearchBar from "@/components/glass/GlassSearchBar";
import GlassSegmentedControl from "@/components/glass/GlassSegmentedControl";
import GlassButton from "@/components/glass/GlassButton";
import GlassToolbar from "@/components/glass/GlassToolbar";
import CardTile from "@/components/catalog/CardTile";
import EmptyState from "@/components/common/EmptyState";
import AccountButton from "@/components/layout/AccountButton";
import ThemeToggle from "@/components/layout/ThemeToggle";
import { searchCatalogue, listSets } from "@/lib/server-fns";
import { cardPrice } from "@/lib/catalog-client";
import { useMoney } from "@/lib/MoneyContext";
import { applyClientFilters, parseCatalogueQuery } from "@/lib/query-parse";
import { formatDate } from "@/lib/format";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { APP } from "@/config/app";

export const Route = createFileRoute("/_site/explore")({
  head: () => ({
    meta: [
      { title: `Explore — ${APP.name}` },
      { name: "description", content: "Search Pokémon cards, sets and sealed products." },
    ],
  }),
  component: ExplorePage,
});

const EXAMPLES = ["Charizard", "Illustration Rare", "Mew under $20", "Pikachu before 2005"];

function ExplorePage() {
  const { isAuthenticated } = useAuth();
  const money = useMoney();
  const search = useServerFn(searchCatalogue);
  const setsFn = useServerFn(listSets);

  const [mode, setMode] = useState("cards");
  const [input, setInput] = useState("");
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);
  const [extra, setExtra] = useState([]);
  const [loadingMore, setLoadingMore] = useState(false);

  const parsed = useMemo(() => parseCatalogueQuery(term), [term]);

  const { data, isFetching, error } = useQuery({
    queryKey: ["catalogue", "cards", parsed.term, parsed.rarity, page],
    enabled: mode === "cards",
    queryFn: async () => {
      const result = await search({
        data: { term: parsed.term || undefined, rarity: parsed.rarity || undefined, page, pageSize: 24 },
      });
      return result;
    },
  });

  const { data: sets = [], isLoading: setsLoading } = useQuery({
    queryKey: ["catalogue", "sets"],
    enabled: mode === "sets",
    queryFn: () => setsFn(),
  });

  const { data: products = [], isLoading: productsLoading } = useQuery({
    queryKey: ["catalogue", "products"],
    enabled: mode === "sealed",
    queryFn: async () => {
      const result = await base44.entities.CatalogProduct.filter({ status: "published" }, { limit: 60 });
      return result.items || [];
    },
  });

  const { data: owned } = useInventoryIndex(isAuthenticated);

  useEffect(() => {
    setPage(1);
    setExtra([]);
  }, [parsed.term, parsed.rarity]);

  const cards = useMemo(() => {
    const base = page === 1 ? data?.cards || [] : extra;
    // "under 20" means 20 in the collector's currency; prices are in dollars.
    const maxPrice = parsed.maxPrice != null ? money.toUsd(parsed.maxPrice) : null;
    return applyClientFilters(base, { maxPrice, yearBefore: parsed.yearBefore, priceOf: cardPrice });
  }, [data, extra, page, parsed.maxPrice, parsed.yearBefore, money]);

  const loadMore = useCallback(async () => {
    setLoadingMore(true);
    try {
      const next = page + 1;
      const result = await search({
        data: { term: parsed.term || undefined, rarity: parsed.rarity || undefined, page: next, pageSize: 24 },
      });
      setExtra((prev) => [...(page === 1 ? data?.cards || [] : prev), ...(result.cards || [])]);
      setPage(next);
    } finally {
      setLoadingMore(false);
    }
  }, [page, parsed, search, data]);

  return (
    <div>
      <div className="mb-5 flex items-start justify-between">
        <GlassToolbar
          eyebrow="Catalogue"
          title="Explore"
          subtitle="Real card records, set metadata and market prices from TCGdex."
          className="mb-0"
        />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <AccountButton />
        </div>
      </div>

      <GlassSearchBar
        value={input}
        onChange={setInput}
        onSubmit={() => setTerm(input)}
        placeholder="Search cards, e.g. Mew under $20"
      />

      <div className="mt-2.5 flex gap-1.5 overflow-x-auto no-scrollbar">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => {
              setInput(example);
              setTerm(example);
            }}
            className="focus-ring shrink-0 rounded-full border border-[var(--line)] bg-[var(--glass)] px-3 py-1.5 text-[11.5px] font-medium text-ink-soft backdrop-blur-xl hover:text-ink"
          >
            {example}
          </button>
        ))}
      </div>

      <div className="mt-4">
        <GlassSegmentedControl
          value={mode}
          onChange={setMode}
          options={[
            { value: "cards", label: "Cards" },
            { value: "sets", label: "Sets" },
            { value: "sealed", label: "Sealed" },
          ]}
        />
      </div>

      {mode === "cards" ? (
        <section className="mt-5">
          {isFetching && page === 1 ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {Array.from({ length: 8 }).map((_, index) => (
                <div key={index} className="aspect-[5/7] animate-pulse rounded-xl bg-[var(--line)]" />
              ))}
            </div>
          ) : error ? (
            <EmptyState
              icon={SearchX}
              title="The catalogue did not answer"
              description={error.message || "The provider could not be reached. Try again in a moment."}
              action={<GlassButton onClick={() => setTerm((value) => `${value} `)}>Try again</GlassButton>}
            />
          ) : cards.length ? (
            <>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                {cards.map((card) => (
                  <CardTile key={card.id} card={card} owned={Boolean(owned?.has(card.id))} />
                ))}
              </div>
              <div className="mt-6 flex justify-center">
                <GlassButton variant="glass" onClick={loadMore} disabled={loadingMore}>
                  {loadingMore ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {loadingMore ? "Loading" : "Load more"}
                </GlassButton>
              </div>
            </>
          ) : (
            <EmptyState
              icon={SearchX}
              artwork="discover"
              title="No cards matched"
              description={
                parsed.maxPrice != null || parsed.yearBefore
                  ? "Nothing in the catalogue fits those filters. Try loosening the price or year."
                  : "Try a shorter name, or the card number printed at the bottom."
              }
            />
          )}
        </section>
      ) : null}

      {mode === "sets" ? (
        <section className="mt-5">
          {setsLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 6 }).map((_, index) => (
                <div key={index} className="h-16 animate-pulse rounded-2xl bg-[var(--line)]" />
              ))}
            </div>
          ) : (
            <ul className="divide-y divide-[var(--line)]">
              {sets.map((set) => (
                <li key={set.id}>
                  <Link
                    to="/sets/$setId"
                    params={{ setId: set.id }}
                    className="focus-ring flex items-center gap-3 rounded-xl px-1 py-3 hover:bg-[var(--canvas-deep)]"
                  >
                    {set.logo ? (
                      <img src={set.logo} alt="" className="h-9 w-auto max-w-[72px] object-contain" loading="lazy" />
                    ) : (
                      <span className="flex h-9 w-12 items-center justify-center rounded bg-[var(--line)]">
                        <Box className="h-4 w-4 text-ink-muted" />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-ink">{set.name}</span>
                      <span className="block truncate text-[11.5px] text-ink-muted">
                        {set.series} · {formatDate(set.releaseDate) || "Unknown release"} · {set.total || "—"} cards
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {mode === "sealed" ? (
        <section className="mt-5">
          {productsLoading ? (
            <div className="h-40 animate-pulse rounded-2xl bg-[var(--line)]" />
          ) : products.length ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {products.map((product) => (
                <Link
                  key={product.id}
                  to="/products/$productId"
                  params={{ productId: product.id }}
                  className="focus-ring block rounded-[22px] border border-[var(--line)] bg-[var(--glass)] p-4 backdrop-blur-xl"
                >
                  <p className="text-[13.5px] font-semibold text-ink">{product.name}</p>
                  <p className="mt-0.5 text-[11.5px] text-ink-muted">
                    {(product.set_names || []).join(" · ") || "Expansion not set"}
                  </p>
                  {product.pack_count ? (
                    <p className="mt-2 text-[11.5px] text-ink-soft">{product.pack_count} booster packs</p>
                  ) : null}
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Box}
              title="No sealed products yet"
              description="Sealed products are added by the catalogue team. Scan one and save it as a custom item in the meantime."
              action={
                <GlassButton as={Link} to="/scan">
                  Scan a product
                </GlassButton>
              }
            />
          )}
        </section>
      ) : null}
    </div>
  );
}

function useInventoryIndex(enabled) {
  return useQuery({
    queryKey: ["inventory", "index"],
    enabled,
    queryFn: async () => {
      const page = await base44.entities.InventoryItem.filter(
        { status: { $ne: "archived" } },
        { limit: 500 }
      );
      return new Set((page.items || []).map((item) => item.catalog_id).filter(Boolean));
    },
  });
}