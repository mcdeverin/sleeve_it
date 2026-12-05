import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Bookmark, Loader2, Plus } from "lucide-react";
import GlassSurface from "@/components/glass/GlassSurface";
import GlassButton from "@/components/glass/GlassButton";
import CardArt from "@/components/common/CardArt";
import EmptyState from "@/components/common/EmptyState";
import { getCardDetail } from "@/lib/server-fns";
import { cardPrice, cardToInventory, priceSourceLabel } from "@/lib/catalog-client";
import { useMoney } from "@/lib/MoneyContext";
import { formatDate } from "@/lib/format";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { notify } from "@/components/glass/GlassToast";

export const Route = createFileRoute("/_site/cards/$cardId")({
  component: CardDetailPage,
});

function CardDetailPage() {
  const money = useMoney();
  const { cardId } = Route.useParams();
  const { user, isAuthenticated, navigateToLogin } = useAuth();
  const queryClient = useQueryClient();
  const getCard = useServerFn(getCardDetail);
  const [saving, setSaving] = useState(null);

  const { data: card, isLoading, error } = useQuery({
    queryKey: ["catalogue", "card", cardId],
    queryFn: () => getCard({ data: { cardId } }),
  });

  const { data: owned = [] } = useQuery({
    queryKey: ["inventory", "card", user?.id, cardId],
    enabled: isAuthenticated && Boolean(user?.id),
    queryFn: async () => {
      const page = await base44.entities.InventoryItem.filter(
        { catalog_id: cardId, created_by_id: user.id, status: { $ne: "archived" } },
        { limit: 100 }
      );
      return page.items || [];
    },
  });

  const price = card ? cardPrice(card) : null;

  const add = async (status) => {
    if (!isAuthenticated) {
      navigateToLogin();
      return;
    }
    setSaving(status);
    try {
      await base44.entities.InventoryItem.create(cardToInventory(card, { status }));
      await queryClient.invalidateQueries({ queryKey: ["inventory"] });
      notify.saved(status === "wishlist" ? "Added to your wishlist" : "Added to your collection");
    } catch (err) {
      notify.error(err?.message || "Could not save this card");
    } finally {
      setSaving(null);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-24 animate-pulse rounded-full bg-[var(--line)]" />
        <div className="h-80 animate-pulse rounded-[26px] bg-[var(--line)]" />
      </div>
    );
  }

  if (error || !card) {
    return (
      <div>
        <Link to="/explore" className="focus-ring mb-6 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-soft">
          <ArrowLeft className="h-3.5 w-3.5" /> Explore
        </Link>
        <EmptyState
          title="This card is not in the catalogue"
          description={error?.message || "The record could not be loaded."}
          action={
            <GlassButton as={Link} to="/explore">
              Search the catalogue
            </GlassButton>
          }
        />
      </div>
    );
  }

  return (
    <div className="animate-fade-up">
      <Link
        to="/explore"
        className="focus-ring mb-5 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-soft hover:text-ink"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Explore
      </Link>

      <div className="grid gap-6 sm:grid-cols-[200px_1fr]">
        <CardArt src={card.images?.large || card.images?.small} alt={card.name} className="w-full max-w-[240px]" />

        <div className="min-w-0">
          <h1 className="text-[26px] font-semibold leading-tight text-ink">{card.name}</h1>
          <p className="mt-1 text-[13px] text-ink-soft">
            {card.set?.name} · {card.number}
            {card.rarity ? ` · ${card.rarity}` : ""}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-[12px]">
            {[
              ["Series", card.set?.series],
              ["Released", formatDate(card.set?.releaseDate)],
              ["Set size", card.set?.total ? `${card.set.total} cards` : null],
              ["Artist", card.artist],
              ["Type", [...(card.types || []), ...(card.subtypes || [])].join(" · ") || card.supertype],
              ["Language", "English (catalogue)"],
            ]
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <div key={label}>
                  <p className="eyebrow">{label}</p>
                  <p className="mt-0.5 text-ink">{value}</p>
                </div>
              ))}
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <GlassButton onClick={() => add("owned")} disabled={saving === "owned"}>
              {saving === "owned" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Add to collection
            </GlassButton>
            <GlassButton variant="glass" onClick={() => add("wishlist")} disabled={saving === "wishlist"}>
              <Bookmark className="h-4 w-4" /> Wishlist
            </GlassButton>
          </div>
        </div>
      </div>

      <GlassSurface className="mt-7 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="eyebrow">Market price</p>
            <p className="mt-1.5 font-heading text-[32px] font-bold leading-none tracking-[-0.03em] text-ink">
              {money.formatPrice(price) || "Unpriced"}
            </p>
            {price ? (
              <p className="mt-1.5 text-[11px] text-ink-muted">
                {priceSourceLabel(price)}
                {price.updatedAt ? ` · updated ${formatDate(price.updatedAt)}` : ""}
                {money.converting ? ` · shown in ${money.currency}` : ""}
              </p>
            ) : (
              <p className="mt-1.5 text-[11.5px] text-ink-muted">
                No market price is published for this print. It is not shown as zero.
              </p>
            )}
          </div>
          {price?.url ? (
            <a
              href={price.url}
              target="_blank"
              rel="noreferrer noopener"
              className="focus-ring shrink-0 rounded-full border border-[var(--line-strong)] px-3 py-1.5 text-[11.5px] font-semibold text-ink-soft hover:text-ink"
            >
              Source
            </a>
          ) : null}
        </div>

        {price?.variants?.length > 1 ? (
          <div className="mt-4 overflow-hidden rounded-xl border border-[var(--line)]">
            <table className="w-full text-left text-[11.5px]">
              <thead>
                <tr className="bg-[var(--canvas-deep)] text-ink-muted">
                  <th className="px-3 py-1.5 font-semibold">Finish</th>
                  <th className="px-3 py-1.5 text-right font-semibold">Low</th>
                  <th className="px-3 py-1.5 text-right font-semibold">Market</th>
                  <th className="px-3 py-1.5 text-right font-semibold">High</th>
                </tr>
              </thead>
              <tbody>
                {price.variants.map((variant) => (
                  <tr key={variant.variant} className="border-t border-[var(--line)]">
                    <td className="px-3 py-1.5 capitalize text-ink">{variant.variant}</td>
                    <td className="px-3 py-1.5 text-right text-ink-soft">{money.format(variant.low) || "—"}</td>
                    <td className="px-3 py-1.5 text-right font-semibold text-ink">{money.format(variant.market)}</td>
                    <td className="px-3 py-1.5 text-right text-ink-soft">{money.format(variant.high) || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {card.pricing?.cardmarket && !price?.converted ? (
          <p className="mt-3 text-[11px] text-ink-muted">
            European market (Cardmarket) trend:{" "}
            {money.formatFrom(card.pricing.cardmarket.market, card.pricing.cardmarket.currency)}.
          </p>
        ) : null}
      </GlassSurface>

      {isAuthenticated ? (
        <GlassSurface className="mt-4 p-5">
          <p className="eyebrow mb-2">In your collection</p>
          {owned.length ? (
            <ul className="space-y-1.5">
              {owned.map((item) => (
                <li key={item.id}>
                  <Link
                    to="/items/$itemId"
                    params={{ itemId: item.id }}
                    className="focus-ring flex items-center justify-between rounded-lg px-1 py-1 text-[12.5px] hover:bg-[var(--line)]"
                  >
                    <span className="text-ink">
                      ×{item.quantity || 1} · {item.condition?.replace(/_/g, " ") || "Not assessed"}
                    </span>
                    <span className="text-ink-muted">{item.status}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[12.5px] text-ink-soft">You do not own a copy of this print yet.</p>
          )}
        </GlassSurface>
      ) : null}
    </div>
  );
}