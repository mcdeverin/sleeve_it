import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ChevronRight, Search, Sparkles } from "lucide-react";
import GlassButton from "@/components/glass/GlassButton";
import GlassSegmentedControl from "@/components/glass/GlassSegmentedControl";
import ItemTile from "@/components/collection/ItemTile";
import Artwork from "@/components/artwork/Artwork";
import ValueSparkline from "@/components/home/ValueSparkline";
import Wordmark from "@/components/layout/Wordmark";
import AccountButton from "@/components/layout/AccountButton";
import NotificationBell from "@/components/notifications/NotificationBell";
import { formatMoney, itemValue } from "@/lib/format";
import { cn } from "@/lib/utils";

const TABS = [
  { value: "all", label: "All" },
  { value: "cards", label: "Cards" },
  { value: "sealed", label: "Sealed" },
  { value: "graded", label: "Graded" },
];

const TYPE_BY_TAB = { cards: "raw_card", sealed: "sealed_product", graded: "graded_card" };

export default function DashboardHome({ items, sessions, loading }) {
  const [tab, setTab] = useState("all");

  const active = useMemo(
    () => items.filter((item) => ["owned", "for_trade", "for_sale"].includes(item.status)),
    [items]
  );

  const counts = useMemo(
    () => ({
      cards: active.filter((item) => item.object_type === "raw_card").reduce((sum, item) => sum + (item.quantity || 1), 0),
      sealed: active.filter((item) => item.object_type === "sealed_product").reduce((sum, item) => sum + (item.quantity || 1), 0),
      graded: active.filter((item) => item.object_type === "graded_card").reduce((sum, item) => sum + (item.quantity || 1), 0),
    }),
    [active]
  );

  const priced = active.filter((item) => item.market_value != null || item.personal_value != null);
  const total = priced.reduce((sum, item) => sum + itemValue(item), 0);

  const withCost = active.filter(
    (item) => item.purchase_price != null && (item.market_value != null || item.personal_value != null)
  );
  const costBasis = withCost.reduce((sum, item) => sum + item.purchase_price * (item.quantity || 1), 0);
  const currentBasis = withCost.reduce((sum, item) => sum + itemValue(item), 0);
  const delta = withCost.length ? currentBasis - costBasis : null;

  const series = useMemo(() => {
    const now = new Date();
    const buckets = [];
    for (let index = 5; index >= 0; index -= 1) {
      const date = new Date(now.getFullYear(), now.getMonth() - index, 1);
      buckets.push({
        key: `${date.getFullYear()}-${date.getMonth()}`,
        label: date.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }),
        added: 0,
      });
    }
    const windowStart = new Date(now.getFullYear(), now.getMonth() - 5, 1).getTime();
    let baseline = 0;
    active.forEach((item) => {
      const created = new Date(item.created_date);
      if (Number.isNaN(created.getTime())) return;
      if (created.getTime() < windowStart) {
        baseline += itemValue(item);
        return;
      }
      const bucket = buckets.find((entry) => entry.key === `${created.getFullYear()}-${created.getMonth()}`);
      if (bucket) bucket.added += itemValue(item);
    });
    let running = baseline;
    return buckets.map((bucket) => {
      running += bucket.added;
      return { label: bucket.label, value: running };
    });
  }, [active]);

  const hasHistory = series.some((point) => point.value > 0);

  const filtered = useMemo(() => {
    const type = TYPE_BY_TAB[tab];
    const list = type ? active.filter((item) => item.object_type === type) : active;
    return [...list].sort((a, b) => new Date(b.created_date) - new Date(a.created_date)).slice(0, 6);
  }, [active, tab]);

  const heroValue =
    active.length && priced.length
      ? total.toLocaleString("en-US", {
          style: "currency",
          currency: "USD",
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : "—";

  return (
    <div className="animate-fade-up">
      <header className="mb-7 flex items-center justify-between">
        <Wordmark />
        <div className="flex items-center gap-2">
          <Link
            to="/explore"
            aria-label="Search the catalogue"
            className="focus-ring flex h-10 w-10 items-center justify-center rounded-full border border-[var(--line)] text-ink-soft transition-colors hover:text-ink"
          >
            <Search className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </Link>
          <NotificationBell />
          <AccountButton />
        </div>
      </header>

      <section>
        <p className="text-[12px] font-medium text-ink-soft">Collection value</p>
        <div className="mt-1.5 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[40px] font-bold leading-none tracking-[-0.03em] text-ink">{heroValue}</p>
            {delta != null && Math.abs(delta) >= 0.01 ? (
              <p className={cn("mt-2 text-[12.5px] font-semibold", delta >= 0 ? "text-positive" : "text-negative")}>
                {delta >= 0 ? "+" : "−"}
                {formatMoney(Math.abs(delta))} vs what you paid
              </p>
            ) : (
              <p className="mt-2 text-[12px] text-ink-muted">
                {active.length === 0
                  ? "Nothing in your collection yet"
                  : `${priced.length} of ${active.length} items priced`}
              </p>
            )}
          </div>
          <GlassButton as={Link} to="/scan" className="shrink-0 rounded-[14px] px-5" size="md">
            <Sparkles className="h-4 w-4" strokeWidth={1.9} />
            Scan
          </GlassButton>
        </div>

        {hasHistory ? <ValueSparkline points={series} /> : null}
        <p className="mt-3 text-[10.5px] leading-relaxed text-ink-muted">
          {hasHistory
            ? "Cumulative estimate of what you have added, valued at today's market prices. Not a price history."
            : "A value trend appears once you have items to value. Nothing is estimated before then."}
        </p>
      </section>

      <section className="mt-6 grid grid-cols-3 gap-2.5">
        {[
          { label: "Cards", value: counts.cards },
          { label: "Sealed", value: counts.sealed },
          { label: "Graded", value: counts.graded },
        ].map((metric) => (
          <div key={metric.label} className="rounded-[16px] border border-[var(--line)] px-3.5 py-3">
            <p className="text-[10.5px] font-medium text-ink-muted">{metric.label}</p>
            <p className="mt-2 text-[22px] font-bold leading-none tracking-tight text-ink">
              {loading ? "—" : metric.value}
            </p>
          </div>
        ))}
      </section>

      {sessions?.length ? (
        <Link to="/scan" search={{ session: sessions[0].id }} className="focus-ring mt-3 block">
          <div className="flex items-center justify-between gap-3 rounded-[16px] border border-[var(--line)] px-4 py-3">
            <div className="min-w-0">
              <p className="text-[12.5px] font-semibold text-ink">Unfinished scan</p>
              <p className="truncate text-[11px] text-ink-muted">
                {sessions[0].detection_count || 0} detected items waiting for review
              </p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" />
          </div>
        </Link>
      ) : null}

      <section className="mt-9">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[15px] font-semibold text-ink">Collection</h2>
          <Link to="/collection" className="text-[12px] font-medium text-ink-soft hover:text-ink">
            View all
          </Link>
        </div>

        <GlassSegmentedControl className="mt-3" value={tab} onChange={setTab} options={TABS} />

        <div className="mt-4">
          {loading ? (
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="aspect-[5/7] animate-pulse rounded-xl bg-[var(--canvas-deep)]" />
              ))}
            </div>
          ) : filtered.length ? (
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              {filtered.map((item) => (
                <ItemTile key={item.id} item={item} minimal />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center rounded-[18px] border border-dashed border-[var(--line-strong)] px-6 py-10 text-center">
              <Artwork name="empty-collection" size="compact" className="mb-5" />
              <p className="text-[14px] font-semibold text-ink">
                {active.length ? "Nothing in this category yet" : "Your collection is empty"}
              </p>
              <p className="mt-1.5 max-w-xs text-[12px] leading-relaxed text-ink-soft">
                {active.length
                  ? "Switch tabs, or scan something new to add it here."
                  : "Start with one photograph of a binder page. Everything on it can be identified in a single pass."}
              </p>
              <GlassButton as={Link} to="/scan" className="mt-5 rounded-[14px]">
                Scan your first card
                <ArrowRight className="h-4 w-4" />
              </GlassButton>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}