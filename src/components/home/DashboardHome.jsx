import { Link } from "@tanstack/react-router";
import { ArrowRight, Box, Camera, ChevronRight, Sparkles } from "lucide-react";
import GlassSurface from "@/components/glass/GlassSurface";
import GlassButton from "@/components/glass/GlassButton";
import GlassSegmentedControl from "@/components/glass/GlassSegmentedControl";
import ItemTile from "@/components/collection/ItemTile";
import Stat from "@/components/common/Stat";
import { formatMoney, itemValue } from "@/lib/format";
import { useAuth } from "@/lib/AuthContext";
import { useState } from "react";

function valueOf(items) {
  return items.reduce((sum, item) => sum + itemValue(item), 0);
}

export default function DashboardHome({ items, sessions, loading }) {
  const { user } = useAuth();
  const [range, setRange] = useState("all");

  const active = items.filter((item) => ["owned", "for_trade", "for_sale"].includes(item.status));
  const cards = active.filter((item) => item.object_type === "raw_card");
  const graded = active.filter((item) => item.object_type === "graded_card");
  const sealed = active.filter((item) => item.object_type === "sealed_product");
  const wishlist = items.filter((item) => item.status === "wishlist");

  const priced = active.filter((item) => item.market_value != null || item.personal_value != null);
  const total = valueOf(priced);
  const recent = [...active]
    .sort((a, b) => new Date(b.created_date) - new Date(a.created_date))
    .slice(0, 6);

  const setProgress = Object.values(
    active.reduce((acc, item) => {
      if (!item.set_id || !item.set_total) return acc;
      acc[item.set_id] = acc[item.set_id] || {
        id: item.set_id,
        name: item.set_name,
        total: item.set_total,
        cards: new Set(),
      };
      acc[item.set_id].cards.add(item.catalog_id || item.card_number || item.title);
      return acc;
    }, {})
  )
    .map((entry) => ({ ...entry, owned: entry.cards.size, pct: Math.round((entry.cards.size / entry.total) * 100) }))
    .filter((entry) => entry.pct > 0 && entry.pct < 100)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 3);

  const firstName = (user?.full_name || "").split(" ")[0];

  return (
    <div className="animate-fade-up">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <p className="eyebrow mb-1.5">{firstName ? `Welcome back, ${firstName}` : "Your collection"}</p>
          <h1 className="serif text-[34px] leading-none text-ink">Today</h1>
        </div>
        <Link
          to="/scan"
          className="focus-ring inline-flex items-center gap-1.5 rounded-full text-[12px] font-semibold text-ink-soft hover:text-ink"
        >
          <Camera className="h-3.5 w-3.5" /> Scan
        </Link>
      </div>

      <GlassSurface className="overflow-hidden p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="eyebrow">Estimated collection value</p>
            <p className="serif mt-2 text-[46px] leading-none text-ink">
              {priced.length ? formatMoney(total) : "—"}
            </p>
            <p className="mt-2 text-[11.5px] text-ink-muted">
              {priced.length
                ? `${priced.length} of ${active.length} items priced. Market estimates, not sale proceeds.`
                : "No priced items yet. Values appear once a catalogue match has a market price."}
            </p>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand/15 text-brand-deep dark:text-brand">
            <Sparkles className="h-5 w-5" strokeWidth={1.7} />
          </span>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-2">
          <Stat label="Raw cards" value={loading ? "…" : cards.reduce((s, i) => s + (i.quantity || 1), 0)} />
          <Stat label="Graded" value={loading ? "…" : graded.reduce((s, i) => s + (i.quantity || 1), 0)} />
          <Stat label="Sealed" value={loading ? "…" : sealed.reduce((s, i) => s + (i.quantity || 1), 0)} />
        </div>

        <div className="mt-5">
          <GlassSegmentedControl
            value={range}
            onChange={setRange}
            compact
            options={[
              { value: "all", label: "Overview" },
              { value: "sets", label: "Sets" },
              { value: "wishlist", label: "Wishlist" },
            ]}
          />
        </div>

        <div className="mt-4">
          {range === "all" ? (
            <p className="text-[12px] leading-relaxed text-ink-soft">
              Valuation history builds as prices are refreshed. Nothing here is reconstructed after the
              fact, so a chart appears once there is more than one observation.
            </p>
          ) : null}

          {range === "sets" ? (
            setProgress.length ? (
              <ul className="space-y-2.5">
                {setProgress.map((entry) => (
                  <li key={entry.id}>
                    <Link
                      to="/sets/$setId"
                      params={{ setId: entry.id }}
                      className="focus-ring block rounded-xl"
                    >
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="truncate font-semibold text-ink">{entry.name}</span>
                        <span className="ml-2 shrink-0 text-ink-muted">
                          {entry.owned}/{entry.total}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--line)]">
                        <div className="h-full rounded-full bg-brand" style={{ width: `${entry.pct}%` }} />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[12px] leading-relaxed text-ink-soft">
                Set progress appears when you own cards from a catalogue set.
              </p>
            )
          ) : null}

          {range === "wishlist" ? (
            wishlist.length ? (
              <div className="flex items-center justify-between">
                <p className="text-[12.5px] text-ink-soft">
                  {wishlist.length} {wishlist.length === 1 ? "item" : "items"} on your wishlist
                </p>
                <Link to="/collection" className="text-[12px] font-semibold text-ink">
                  View
                </Link>
              </div>
            ) : (
              <p className="text-[12px] text-ink-soft">Nothing on your wishlist yet.</p>
            )
          ) : null}
        </div>
      </GlassSurface>

      {sessions?.length ? (
        <Link to="/scan" search={{ session: sessions[0].id }} className="focus-ring mt-4 block">
          <GlassSurface className="flex items-center justify-between gap-3 px-5 py-4">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-ink">Unfinished scan</p>
              <p className="truncate text-[11.5px] text-ink-muted">
                {sessions[0].detection_count || 0} detected items waiting for review
              </p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" />
          </GlassSurface>
        </Link>
      ) : null}

      <section className="mt-9">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-[15px] font-semibold text-ink">Recently added</h2>
          {active.length ? (
            <Link to="/collection" className="text-[12px] font-semibold text-ink-soft hover:text-ink">
              All items
            </Link>
          ) : null}
        </div>

        {loading ? (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="aspect-[5/7] animate-pulse rounded-xl bg-[var(--line)]" />
            ))}
          </div>
        ) : recent.length ? (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {recent.map((item) => (
              <ItemTile key={item.id} item={item} />
            ))}
          </div>
        ) : (
          <GlassSurface className="flex flex-col items-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand/15 text-brand-deep dark:text-brand">
              <Box className="h-5 w-5" strokeWidth={1.6} />
            </span>
            <h3 className="mt-4 text-[15px] font-semibold text-ink">Your collection is empty</h3>
            <p className="mt-1.5 max-w-xs text-[12.5px] leading-relaxed text-ink-soft">
              Start with one photograph of your binder page. Everything on it can be identified in a
              single pass.
            </p>
            <GlassButton as={Link} to="/scan" className="mt-5">
              Scan your first card
              <ArrowRight className="h-4 w-4" />
            </GlassButton>
          </GlassSurface>
        )}
      </section>

      <section className="mt-9 grid gap-3 sm:grid-cols-2">
        <Link to="/explore" className="focus-ring block">
          <GlassSurface className="flex h-full items-center justify-between gap-3 px-5 py-4">
            <div>
              <p className="text-[13px] font-semibold text-ink">Browse the catalogue</p>
              <p className="text-[11.5px] text-ink-muted">Sets, cards and sealed products</p>
            </div>
            <ChevronRight className="h-4 w-4 text-ink-muted" />
          </GlassSurface>
        </Link>
        <Link to="/insights" className="focus-ring block">
          <GlassSurface className="flex h-full items-center justify-between gap-3 px-5 py-4">
            <div>
              <p className="text-[13px] font-semibold text-ink">Collection insights</p>
              <p className="text-[11.5px] text-ink-muted">Value, spending and duplicates</p>
            </div>
            <ChevronRight className="h-4 w-4 text-ink-muted" />
          </GlassSurface>
        </Link>
      </section>
    </div>
  );
}