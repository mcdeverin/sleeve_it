import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, ArrowUpRight, Box } from "lucide-react";
import GlassSurface from "@/components/glass/GlassSurface";
import GlassToolbar from "@/components/glass/GlassToolbar";
import EmptyState from "@/components/common/EmptyState";
import Stat from "@/components/common/Stat";
import AccountButton from "@/components/layout/AccountButton";
import { useInventory } from "@/hooks/useInventory";
import { formatDate, itemValue, statusLabel } from "@/lib/format";
import { useMoney } from "@/lib/MoneyContext";
import { base44 } from "@/api/base44Client";

export const Route = createFileRoute("/_authed/insights")({
  component: InsightsPage,
});

function Bar({ label, value, max, sub }) {
  const money = useMoney();
  const pct = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return (
    <li>
      <div className="flex items-baseline justify-between text-[12px]">
        <span className="truncate font-medium text-ink">{label}</span>
        <span className="ml-2 shrink-0 text-ink-soft">{money.format(value)}</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--line)]">
        <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
      </div>
      {sub ? <p className="mt-1 text-[10.5px] text-ink-muted">{sub}</p> : null}
    </li>
  );
}

function InsightsPage() {
  const money = useMoney();
  const { data: items = [], isLoading } = useInventory({ status: { $ne: "archived" } });

  const { data: sessions = [] } = useQuery({
    queryKey: ["opening-sessions"],
    queryFn: async () => {
      const page = await base44.entities.OpeningSession.filter({}, { sort: "-created_date", limit: 50 });
      return page.items || [];
    },
  });

  const active = items.filter((item) => ["owned", "for_trade", "for_sale"].includes(item.status));
  const priced = active.filter((item) => item.market_value != null || item.personal_value != null);
  const totalValue = priced.reduce((sum, item) => sum + itemValue(item), 0);

  const withCost = active.filter((item) => item.purchase_price != null);
  const totalSpend = withCost.reduce((sum, item) => sum + item.purchase_price * (item.quantity || 1), 0);
  const comparable = withCost.filter((item) => item.market_value != null);
  const comparableValue = comparable.reduce((sum, item) => sum + itemValue(item), 0);
  const comparableCost = comparable.reduce((sum, item) => sum + item.purchase_price * (item.quantity || 1), 0);
  const difference = comparable.length ? comparableValue - comparableCost : null;

  const bySet = useMemo(() => {
    const groups = {};
    priced.forEach((item) => {
      const key = item.set_name || (item.object_type === "sealed_product" ? "Sealed products" : "Unattributed");
      groups[key] = (groups[key] || 0) + itemValue(item);
    });
    return Object.entries(groups).sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [priced]);

  const byRarity = useMemo(() => {
    const groups = {};
    priced.forEach((item) => {
      const key = item.rarity || (item.object_type === "sealed_product" ? "Sealed" : "Unspecified");
      groups[key] = (groups[key] || 0) + itemValue(item);
    });
    return Object.entries(groups).sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [priced]);

  const mostValuable = [...priced].sort((a, b) => itemValue(b) - itemValue(a)).slice(0, 5);

  const duplicates = useMemo(() => {
    const groups = {};
    active.forEach((item) => {
      if ((item.quantity || 1) < 2) return;
      const key = item.catalog_id || `${item.title}|${item.set_name}`;
      groups[key] = groups[key] || { title: item.title, set: item.set_name, count: 0, value: 0 };
      groups[key].count += item.quantity || 1;
      groups[key].value += itemValue(item);
    });
    return Object.values(groups).sort((a, b) => b.count - a.count).slice(0, 5);
  }, [active]);

  const wishlist = items.filter((item) => item.status === "wishlist");
  const wishlistValue = wishlist.reduce((sum, item) => sum + itemValue(item), 0);

  const completedSessions = sessions.filter((session) => session.status === "completed");
  const pulledCards = active.filter((item) => item.opening_session_id);

  const maxSet = bySet.length ? bySet[0][1] : 0;
  const maxRarity = byRarity.length ? byRarity[0][1] : 0;

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-40 animate-pulse rounded-full bg-[var(--line)]" />
        <div className="h-48 animate-pulse rounded-[26px] bg-[var(--line)]" />
      </div>
    );
  }

  if (!items.length) {
    return (
      <div>
        <GlassToolbar eyebrow="Analytics" title="Insights" />
        <EmptyState
          icon={Box}
          artwork="insights"
          title="Nothing to analyse yet"
          description="Insights are built from your own items. Add a few cards and the numbers appear here."
          action={
            <Link to="/scan" className="text-[12.5px] font-semibold text-ink underline decoration-[var(--line-strong)]">
              Scan your first card
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="animate-fade-up">
      <GlassToolbar
        eyebrow="Analytics"
        title="Insights"
        subtitle="Everything below is calculated from your own records. Missing data is called out, never filled in."
        right={<AccountButton />}
      />

      <GlassSurface className="p-6">
        <p className="eyebrow">Estimated collection value</p>
        <p className="mt-2 font-heading text-[40px] font-bold leading-none tracking-[-0.03em] text-ink">
          {money.format(totalValue)}
        </p>
        <p className="mt-2 text-[11.5px] leading-relaxed text-ink-muted">
          {priced.length} of {active.length} active items have a price. This is a market estimate, not
          realised profit.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Recorded spend" value={withCost.length ? money.format(totalSpend) : "—"} hint={`${withCost.length} items with a purchase price`} />
          <Stat
            label="Unrealised change"
            value={difference == null ? "—" : money.format(difference)}
            hint={
              comparable.length
                ? `${comparable.length} items with both cost and price`
                : "Needs purchase and market prices"
            }
          />
          <Stat label="Wishlist value" value={wishlist.length ? money.format(wishlistValue) : "—"} hint={`${wishlist.length} items`} />
          <Stat label="Opening sessions" value={String(completedSessions.length)} hint={`${pulledCards.length} cards from packs`} />
        </div>

        {difference != null ? (
          <p className="mt-4 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-muted">
            <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
            Change is the difference between what you paid and today&apos;s estimate for the same items. It is
            unrealised: nothing has been sold. Items without a recorded cost are excluded.
          </p>
        ) : null}
      </GlassSurface>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <GlassSurface className="p-5">
          <p className="eyebrow mb-3">Value by set</p>
          {bySet.length ? (
            <ul className="space-y-3">
              {bySet.map(([label, value]) => (
                <Bar key={label} label={label} value={value} max={maxSet} />
              ))}
            </ul>
          ) : (
            <p className="text-[12px] text-ink-soft">No priced items to group yet.</p>
          )}
        </GlassSurface>

        <GlassSurface className="p-5">
          <p className="eyebrow mb-3">Value by rarity</p>
          {byRarity.length ? (
            <ul className="space-y-3">
              {byRarity.map(([label, value]) => (
                <Bar key={label} label={label} value={value} max={maxRarity} />
              ))}
            </ul>
          ) : (
            <p className="text-[12px] text-ink-soft">No priced items to group yet.</p>
          )}
        </GlassSurface>
      </div>

      <GlassSurface className="mt-4 p-5">
        <p className="eyebrow mb-3">Most valuable</p>
        {mostValuable.length ? (
          <ul className="divide-y divide-[var(--line)]">
            {mostValuable.map((item) => (
              <li key={item.id}>
                <Link
                  to="/items/$itemId"
                  params={{ itemId: item.id }}
                  className="focus-ring flex items-center justify-between gap-3 py-2.5"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[12.5px] font-semibold text-ink">{item.title}</span>
                    <span className="block truncate text-[11px] text-ink-muted">
                      {item.set_name || statusLabel(item.status)} · ×{item.quantity || 1}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-[12.5px] font-semibold text-ink">
                    {money.format(itemValue(item))}
                    <ArrowUpRight className="h-3.5 w-3.5 text-ink-muted" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[12px] text-ink-soft">No priced items yet.</p>
        )}
      </GlassSurface>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <GlassSurface className="p-5">
          <p className="eyebrow mb-3">Largest duplicate groups</p>
          {duplicates.length ? (
            <ul className="space-y-2">
              {duplicates.map((group) => (
                <li key={`${group.title}-${group.set}`} className="flex items-center justify-between text-[12px]">
                  <span className="min-w-0 truncate text-ink">{group.title}</span>
                  <span className="ml-2 shrink-0 text-ink-muted">×{group.count}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[12px] text-ink-soft">No duplicates recorded.</p>
          )}
        </GlassSurface>

        <GlassSurface className="p-5">
          <p className="eyebrow mb-3">Opening history</p>
          {completedSessions.length ? (
            <ul className="space-y-2">
              {completedSessions.slice(0, 4).map((session) => (
                <li key={session.id} className="flex items-center justify-between text-[12px]">
                  <Link
                    to="/opening/$sessionId"
                    params={{ sessionId: session.id }}
                    className="focus-ring min-w-0 truncate text-ink hover:underline"
                  >
                    {session.product_title || "Sealed product"}
                  </Link>
                  <span className="ml-2 shrink-0 text-ink-muted">{formatDate(session.completed_date)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[12px] leading-relaxed text-ink-soft">
              No completed opening sessions. Personal pull rates appear here once you have recorded a
              meaningful number of packs.
            </p>
          )}
        </GlassSurface>
      </div>

      <p className="mt-6 text-[10.5px] leading-relaxed text-ink-muted">
        Historical valuation charts appear only when there is more than one recorded observation. Nothing
        on this screen is reconstructed or estimated beyond the prices the catalogue reports.
      </p>
    </div>
  );
}