import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Archive, Box, Check, Grid2x2, List, Plus, SearchX, Trash2, X } from "lucide-react";
import GlassSurface from "@/components/glass/GlassSurface";
import GlassButton from "@/components/glass/GlassButton";
import GlassSegmentedControl from "@/components/glass/GlassSegmentedControl";
import GlassSearchBar from "@/components/glass/GlassSearchBar";
import GlassFilter from "@/components/glass/GlassFilter";
import GlassToolbar from "@/components/glass/GlassToolbar";
import ItemTile from "@/components/collection/ItemTile";
import EmptyState from "@/components/common/EmptyState";
import FilterSheet from "@/components/collection/FilterSheet";
import ItemFormSheet from "@/components/collection/ItemFormSheet";
import AccountButton from "@/components/layout/AccountButton";
import { notify } from "@/components/glass/GlassToast";
import { useInventory } from "@/hooks/useInventory";
import { itemValue, statusLabel } from "@/lib/format";
import { useMoney } from "@/lib/MoneyContext";
import { base44 } from "@/api/base44Client";
import { APP } from "@/config/app";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/collection")({
  validateSearch: (search) => ({
    q: typeof search.q === "string" && search.q.trim() ? search.q.slice(0, 120) : undefined,
  }),
  component: CollectionPage,
});

const TABS = [
  { value: "all", label: "All" },
  { value: "cards", label: "Cards" },
  { value: "sealed", label: "Sealed" },
  { value: "graded", label: "Graded" },
  { value: "wishlist", label: "Wishlist" },
];

const SORTS = [
  { value: "recent", label: "Recently added" },
  { value: "value_high", label: "Highest value" },
  { value: "value_low", label: "Lowest value" },
  { value: "name", label: "Name" },
  { value: "set", label: "Set" },
];

const EMPTY_FILTERS = {
  set: "",
  rarity: "",
  condition: "",
  status: "",
  finish: "",
  language: "",
  duplicates: false,
  unpriced: false,
};

function CollectionPage() {
  const money = useMoney();
  const queryClient = useQueryClient();
  const { data: items = [], isLoading } = useInventory({ status: { $ne: "archived" } });
  const [tab, setTab] = useState("all");
  const [view, setView] = useState("grid");
  const { q } = Route.useSearch();
  const [term, setTerm] = useState(q || "");
  const [sort, setSort] = useState("recent");
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [filterOpen, setFilterOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);

  const options = useMemo(
    () => ({
      sets: [...new Set(items.map((item) => item.set_name).filter(Boolean))].sort(),
      rarities: [...new Set(items.map((item) => item.rarity).filter(Boolean))].sort(),
      languages: [...new Set(items.map((item) => item.language).filter(Boolean))].sort(),
    }),
    [items]
  );

  const filtered = useMemo(() => {
    let list = items;

    if (tab === "cards") list = list.filter((item) => item.object_type === "raw_card");
    if (tab === "sealed") list = list.filter((item) => item.object_type === "sealed_product");
    if (tab === "graded") list = list.filter((item) => item.object_type === "graded_card");
    if (tab === "wishlist") list = list.filter((item) => item.status === "wishlist");

    if (term.trim()) {
      const needle = term.trim().toLowerCase();
      list = list.filter((item) =>
        [item.title, item.set_name, item.card_number, item.rarity]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(needle))
      );
    }

    if (filters.set) list = list.filter((item) => item.set_name === filters.set);
    if (filters.rarity) list = list.filter((item) => item.rarity === filters.rarity);
    if (filters.condition) list = list.filter((item) => item.condition === filters.condition);
    if (filters.status) list = list.filter((item) => item.status === filters.status);
    if (filters.finish) list = list.filter((item) => item.finish === filters.finish);
    if (filters.language) list = list.filter((item) => item.language === filters.language);
    if (filters.duplicates) list = list.filter((item) => (item.quantity || 1) > 1);
    if (filters.unpriced) list = list.filter((item) => item.market_value == null && item.personal_value == null);

    const sorted = [...list];
    if (sort === "value_high") sorted.sort((a, b) => itemValue(b) - itemValue(a));
    else if (sort === "value_low") sorted.sort((a, b) => itemValue(a) - itemValue(b));
    else if (sort === "name") sorted.sort((a, b) => a.title.localeCompare(b.title));
    else if (sort === "set") sorted.sort((a, b) => (a.set_name || "").localeCompare(b.set_name || ""));
    else sorted.sort((a, b) => new Date(b.created_date) - new Date(a.created_date));

    return sorted;
  }, [items, tab, term, filters, sort]);

  const activeFilters = Object.entries(filters).filter(([, value]) => value && value !== "").length;
  const totalValue = filtered.reduce((sum, item) => sum + itemValue(item), 0);

  const toggleSelect = (id) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((value) => value !== id) : [...prev, id]));

  const runBulk = async (action) => {
    if (!selected.length) return;
    setBusy(true);
    try {
      if (action === "delete") {
        await base44.entities.InventoryItem.deleteMany({ id: { $in: selected } });
        notify.saved(`${selected.length} items deleted`);
      } else {
        await base44.entities.InventoryItem.updateMany(
          { id: { $in: selected } },
          { $set: { status: action } }
        );
        notify.saved(`Marked ${selected.length} items as ${statusLabel(action)}`);
      }
      await queryClient.invalidateQueries({ queryKey: ["inventory"] });
      setSelected([]);
      setSelecting(false);
    } catch (err) {
      notify.error(err?.message || "That change could not be applied");
    } finally {
      setBusy(false);
    }
  };

  const addItem = async (payload) => {
    await base44.entities.InventoryItem.create({
      ...payload,
      object_type: payload.object_type || "custom",
      status: "owned",
      verification: "unverified",
      confidence: "unidentified",
      purchase_currency: APP.currency,
    });
    await queryClient.invalidateQueries({ queryKey: ["inventory"] });
    notify.saved("Item added");
  };

  return (
    <div className="animate-fade-up">
      <GlassToolbar
        eyebrow="Inventory"
        title="Collection"
        subtitle={
          isLoading
            ? "Loading your items…"
            : `${filtered.length} ${filtered.length === 1 ? "item" : "items"} · ${money.format(totalValue)} estimated`
        }
        right={
          <div className="flex items-center gap-1.5">
            <GlassButton
              size="icon-sm"
              variant="glass"
              onClick={() => setView(view === "grid" ? "list" : "grid")}
              aria-label={view === "grid" ? "Switch to list" : "Switch to grid"}
            >
              {view === "grid" ? <List className="h-4 w-4" /> : <Grid2x2 className="h-4 w-4" />}
            </GlassButton>
            <GlassButton size="icon-sm" variant="glass" onClick={() => setAddOpen(true)} aria-label="Add an item">
              <Plus className="h-4 w-4" />
            </GlassButton>
            <AccountButton />
          </div>
        }
      />

      <GlassSegmentedControl value={tab} onChange={setTab} options={TABS} />

      <div className="mt-3">
        <GlassSearchBar value={term} onChange={setTerm} placeholder="Search your collection" />
      </div>

      <div className="mt-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        <GlassFilter
          label="Filters"
          value={activeFilters ? String(activeFilters) : ""}
          active={activeFilters > 0}
          onClick={() => setFilterOpen(true)}
          onClear={() => setFilters(EMPTY_FILTERS)}
        />
        <select
          value={sort}
          onChange={(event) => setSort(event.target.value)}
          className="focus-ring shrink-0 rounded-full border border-[var(--line)] bg-[var(--glass)] px-3.5 py-2 text-[12.5px] font-semibold text-ink-soft backdrop-blur-xl"
        >
          {SORTS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => {
            setSelecting((value) => !value);
            setSelected([]);
          }}
          className={cn(
            "focus-ring shrink-0 rounded-full border px-3.5 py-2 text-[12.5px] font-semibold transition-colors",
            selecting
              ? "border-transparent bg-brand-deep text-white"
              : "border-[var(--line)] text-ink-soft"
          )}
        >
          {selecting ? "Done" : "Select"}
        </button>
      </div>

      {selecting ? (
        <GlassSurface className="mt-3 flex items-center justify-between gap-2 px-4 py-2.5">
          <p className="text-[12px] font-semibold text-ink">{selected.length} selected</p>
          <div className="flex items-center gap-1.5">
            <GlassButton size="sm" variant="ghost" disabled={busy || !selected.length} onClick={() => runBulk("sold")}>
              Sold
            </GlassButton>
            <GlassButton size="sm" variant="ghost" disabled={busy || !selected.length} onClick={() => runBulk("archived")}>
              <Archive className="h-3.5 w-3.5" /> Archive
            </GlassButton>
            <GlassButton size="sm" variant="danger" disabled={busy || !selected.length} onClick={() => runBulk("delete")}>
              <Trash2 className="h-3.5 w-3.5" />
            </GlassButton>
            <GlassButton size="icon-sm" variant="ghost" onClick={() => setSelected([])} aria-label="Clear selection">
              <X className="h-3.5 w-3.5" />
            </GlassButton>
          </div>
        </GlassSurface>
      ) : null}

      <div className="mt-5">
        {isLoading ? (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
            {Array.from({ length: 9 }).map((_, index) => (
              <div key={index} className="aspect-[5/7] animate-pulse rounded-xl bg-[var(--line)]" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={tab === "wishlist" ? Box : SearchX}
            artwork={
              items.length === 0 ? "collection" : tab === "wishlist" ? "wishlist" : undefined
            }
            title={
              items.length === 0
                ? "Nothing here yet"
                : tab === "wishlist"
                  ? "Your wishlist is empty"
                  : "No items match"
            }
            description={
              items.length === 0
                ? "Scan a card or add one manually. Everything you own lives here."
                : "Adjust the search or clear a filter to see more."
            }
            action={
              items.length === 0 ? (
                <GlassButton as={Link} to="/scan">
                  Scan something
                </GlassButton>
              ) : (
                <GlassButton variant="glass" onClick={() => { setFilters(EMPTY_FILTERS); setTerm(""); }}>
                  Clear filters
                </GlassButton>
              )
            }
          />
        ) : view === "grid" ? (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
            {filtered.map((item) => (
              <ItemTile
                key={item.id}
                item={item}
                onSelect={selecting ? () => toggleSelect(item.id) : undefined}
                selected={selected.includes(item.id)}
              />
            ))}
          </div>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {filtered.map((item) => (
              <li key={item.id} className="flex items-center gap-2">
                {selecting ? (
                  <button
                    type="button"
                    onClick={() => toggleSelect(item.id)}
                    aria-label="Select item"
                    className={cn(
                      "focus-ring flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                      selected.includes(item.id)
                        ? "border-brand-deep bg-brand-deep text-white"
                        : "border-[var(--line-strong)]"
                    )}
                  >
                    {selected.includes(item.id) ? <Check className="h-3 w-3" /> : null}
                  </button>
                ) : null}
                <div className="min-w-0 flex-1">
                  <Link
                    to="/items/$itemId"
                    params={{ itemId: item.id }}
                    className="focus-ring flex items-center gap-3 rounded-xl py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-ink">{item.title}</p>
                      <p className="truncate text-[11.5px] text-ink-muted">
                        {item.set_name || statusLabel(item.status)}
                        {item.card_number ? ` · ${item.card_number}` : ""}
                        {item.quantity > 1 ? ` · ×${item.quantity}` : ""}
                      </p>
                    </div>
                    <p className="shrink-0 text-[12.5px] font-semibold text-ink-soft">
                      {item.market_value != null || item.personal_value != null
                        ? money.format(itemValue(item))
                        : "Unpriced"}
                    </p>
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <FilterSheet
        open={filterOpen}
        onOpenChange={setFilterOpen}
        filters={filters}
        setFilters={setFilters}
        options={options}
      />

      <ItemFormSheet open={addOpen} onOpenChange={setAddOpen} onSave={addItem} />
    </div>
  );
}