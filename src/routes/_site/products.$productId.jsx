import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Info, Loader2, PackageOpen, Plus } from "lucide-react";
import GlassSurface from "@/components/glass/GlassSurface";
import GlassButton from "@/components/glass/GlassButton";
import CardArt from "@/components/common/CardArt";
import EmptyState from "@/components/common/EmptyState";
import { getSetDetail } from "@/lib/server-fns";
import { useCompleteCards } from "@/hooks/useCompleteCards";
import { cardPrice } from "@/lib/catalog-client";
import { useMoney } from "@/lib/MoneyContext";
import { formatDate, productTypeLabel } from "@/lib/format";
import { base44 } from "@/api/base44Client";
import { ACTIVE_STATUSES } from "@/lib/collection-rules";
import { useAuth } from "@/lib/AuthContext";
import { notify } from "@/components/glass/GlassToast";

export const Route = createFileRoute("/_site/products/$productId")({
  component: ProductDetailPage,
});

function ProductDetailPage() {
  const money = useMoney();
  const { productId } = Route.useParams();
  const { user, isAuthenticated, navigateToLogin } = useAuth();
  const queryClient = useQueryClient();
  const getSet = useServerFn(getSetDetail);
  const [saving, setSaving] = useState(false);

  const { data: product, isLoading, error } = useQuery({
    queryKey: ["catalogue", "product", productId],
    queryFn: () => base44.entities.CatalogProduct.get(productId),
  });

  const primarySetId = product?.set_ids?.[0];

  const { data: setData } = useQuery({
    queryKey: ["catalogue", "set", primarySetId],
    enabled: Boolean(primarySetId),
    queryFn: () => getSet({ data: { setId: primarySetId } }),
  });

  const { data: pullRates = [] } = useQuery({
    queryKey: ["pull-rates", primarySetId],
    enabled: Boolean(primarySetId),
    queryFn: async () => {
      const page = await base44.entities.PullRateObservation.filter({ set_id: primarySetId }, { limit: 50 });
      return page.items || [];
    },
  });

  const { data: owned = [] } = useQuery({
    queryKey: ["inventory", "product", user?.id, productId],
    enabled: isAuthenticated && Boolean(user?.id),
    queryFn: async () => {
      // Sealed copies held now; opened, sold and wishlist records are not on the shelf.
      const page = await base44.entities.InventoryItem.filter(
        { catalog_id: productId, created_by_id: user.id, status: { $in: ACTIVE_STATUSES } },
        { limit: 100 }
      );
      return page.items || [];
    },
  });

  // Modern sets number their chase cards past the official count (secret rares),
  // so only those are priced; older sets without them price every card.
  const chaseCandidates = useMemo(() => {
    const cards = setData?.cards || [];
    const official = setData?.set?.printedTotal;
    const secret = official ? cards.filter((card) => Number.parseInt(card.number, 10) > official) : [];
    return secret.length ? secret : cards;
  }, [setData]);
  const { cards: pricedCandidates, loading: pricingChase } = useCompleteCards(chaseCandidates);

  const chase = useMemo(() => {
    return [...pricedCandidates]
      .filter((card) => cardPrice(card)?.market != null)
      .sort((a, b) => cardPrice(b).market - cardPrice(a).market)
      .slice(0, 6);
  }, [pricedCandidates]);

  const addToCollection = async () => {
    if (!isAuthenticated) {
      navigateToLogin();
      return;
    }
    setSaving(true);
    try {
      await base44.entities.InventoryItem.create({
        object_type: "sealed_product",
        title: product.name,
        catalog_source: "catalog_product",
        catalog_id: product.id,
        set_id: primarySetId || null,
        set_name: (product.set_names || [])[0] || null,
        image_url: product.image_url || null,
        quantity: 1,
        status: "owned",
        verification: "verified",
        confidence: "matched",
        purchase_price: product.retail_price ?? null,
        purchase_currency: product.retail_currency || "USD",
        notes: product.barcode ? `Barcode ${product.barcode}` : null,
      });
      await queryClient.invalidateQueries({ queryKey: ["inventory"] });
      notify.saved("Added to your collection");
    } catch (err) {
      notify.error(err?.message || "Could not save this product");
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) {
    return <div className="h-72 animate-pulse rounded-[26px] bg-[var(--line)]" />;
  }

  if (error || !product) {
    return (
      <EmptyState
        title="Product unavailable"
        description="This sealed product is not in the catalogue."
        action={
          <GlassButton as={Link} to="/explore">
            Back to explore
          </GlassButton>
        }
      />
    );
  }

  const sealedCount = owned.reduce((sum, item) => sum + (item.quantity || 0), 0);

  return (
    <div className="animate-fade-up">
      <Link
        to="/explore"
        className="focus-ring mb-5 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-soft hover:text-ink"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Explore
      </Link>

      <GlassSurface className="p-6">
        <div className="flex items-start gap-4">
          {product.image_url ? (
            <CardArt src={product.image_url} alt={product.name} ratio="aspect-square" className="w-24 shrink-0" />
          ) : (
            <span className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl bg-[var(--line)] text-ink-muted">
              <PackageOpen className="h-7 w-7" strokeWidth={1.4} />
            </span>
          )}
          <div className="min-w-0">
            <p className="eyebrow">{productTypeLabel(product.product_type) || product.product_type}</p>
            <h1 className="mt-1 text-[22px] font-semibold leading-tight text-ink">{product.name}</h1>
            <p className="mt-1 text-[12px] text-ink-soft">
              {(product.set_names || []).join(" · ") || "Expansion not recorded"}
              {product.release_date ? ` · ${formatDate(product.release_date)}` : ""}
            </p>
            {product.pokemon_center_exclusive ? (
              <span className="mt-2 inline-block rounded-full bg-brand/15 px-2 py-0.5 text-[10.5px] font-bold text-brand-deep dark:text-brand">
                Pokémon Center exclusive
              </span>
            ) : null}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 text-[12px] sm:grid-cols-4">
          {[
            ["Booster packs", product.pack_count ? String(product.pack_count) : null],
            ["Retail price", product.retail_price ? money.formatFrom(product.retail_price, product.retail_currency || "USD") : null],
            ["Barcode", product.barcode],
            ["Region", product.region],
          ]
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <div key={label}>
                <p className="eyebrow">{label}</p>
                <p className="mt-0.5 text-ink">{value}</p>
              </div>
            ))}
        </div>

        {product.description ? (
          <p className="mt-4 text-[12.5px] leading-relaxed text-ink-soft">{product.description}</p>
        ) : null}

        <div className="mt-5 flex flex-wrap gap-2">
          <GlassButton onClick={addToCollection} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Add to collection
          </GlassButton>
          {isAuthenticated && sealedCount > 0 ? (
            <GlassButton as={Link} to="/collection" variant="glass">
              You own {sealedCount}
            </GlassButton>
          ) : null}
        </div>

        <p className="mt-4 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-muted">
          <Info className="mt-0.5 h-3 w-3 shrink-0" />
          Sealed market value is not published for this product. Sleeve It never shows an estimate as
          if it were a real price.
        </p>
      </GlassSurface>

      {(product.promo_cards || []).length || (product.accessories || []).length ? (
        <GlassSurface className="mt-4 p-5">
          <p className="eyebrow mb-3">What is inside</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {(product.promo_cards || []).length ? (
              <div>
                <p className="text-[12px] font-semibold text-ink">Promo cards</p>
                <ul className="mt-1 space-y-1 text-[12px] text-ink-soft">
                  {product.promo_cards.map((promo) => (
                    <li key={promo}>{promo}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {(product.accessories || []).length ? (
              <div>
                <p className="text-[12px] font-semibold text-ink">Accessories</p>
                <ul className="mt-1 space-y-1 text-[12px] text-ink-soft">
                  {product.accessories.map((accessory) => (
                    <li key={accessory}>{accessory}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </GlassSurface>
      ) : null}

      <section className="mt-6">
        <h2 className="text-[15px] font-semibold text-ink">Chase cards in this expansion</h2>
        {chase.length ? (
          <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-6">
            {chase.map((card) => (
              <Link
                key={card.id}
                to="/cards/$cardId"
                params={{ cardId: card.id }}
                className="focus-ring block"
              >
                <CardArt src={card.images?.small} alt={card.name} />
                <p className="mt-1.5 truncate text-[11.5px] font-semibold text-ink">{card.name}</p>
                <p className="text-[11px] text-ink-muted">{money.formatPrice(cardPrice(card))}</p>
              </Link>
            ))}
          </div>
        ) : pricingChase ? (
          <p className="mt-2 flex items-center gap-2 text-[12px] text-ink-soft">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading market prices…
          </p>
        ) : (
          <p className="mt-2 text-[12px] text-ink-soft">
            No priced cards are available for the included expansion yet.
          </p>
        )}
        <p className="mt-3 text-[10.5px] leading-relaxed text-ink-muted">
          Highest market values in the included expansion. This is not a prediction of what you will pull.
        </p>
      </section>

      <GlassSurface className="mt-6 p-5">
        <p className="eyebrow mb-2">Pull rates</p>
        {pullRates.length ? (
          <ul className="space-y-2">
            {pullRates.map((rate) => (
              <li key={rate.id} className="rounded-xl bg-[var(--canvas-deep)] px-3 py-2">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-semibold text-ink">{rate.rarity || rate.card_ref || "Rarity"}</span>
                  <span className="text-ink-soft">{(rate.probability * 100).toFixed(2)}%</span>
                </div>
                <p className="mt-0.5 text-[10.5px] text-ink-muted">
                  {rate.sample_size ? `${rate.sample_size} packs sampled · ` : ""}
                  {rate.source}
                  {rate.observed_at ? ` · ${formatDate(rate.observed_at)}` : ""}
                </p>
                {rate.limitations ? (
                  <p className="mt-1 text-[10.5px] leading-relaxed text-ink-muted">{rate.limitations}</p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[12.5px] leading-relaxed text-ink-soft">
            Pull-rate data unavailable. Sleeve It does not estimate probabilities without a published
            sample.
          </p>
        )}
      </GlassSurface>
    </div>
  );
}