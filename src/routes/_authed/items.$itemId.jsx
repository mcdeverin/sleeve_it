import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Link2, Loader2, PackageOpen, Trash2 } from "lucide-react";
import GlassSurface from "@/components/glass/GlassSurface";
import GlassButton from "@/components/glass/GlassButton";
import GlassModal from "@/components/glass/GlassModal";
import CardArt from "@/components/common/CardArt";
import EmptyState from "@/components/common/EmptyState";
import CandidatePicker from "@/components/scan/CandidatePicker";
import { notify } from "@/components/glass/GlassToast";
import { CONDITIONS, FINISHES, OBJECT_TYPES, STATUSES, formatDate } from "@/lib/format";
import { useMoney } from "@/lib/MoneyContext";
import { roundMoney } from "@/lib/money";
import { cardPrice, priceSourceLabel } from "@/lib/catalog-client";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";

export const Route = createFileRoute("/_authed/items/$itemId")({
  component: ItemDetailPage,
});

function ItemDetailPage() {
  const money = useMoney();
  const { itemId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [signedPhoto, setSignedPhoto] = useState(null);

  const { data: item, isPending } = useQuery({
    queryKey: ["inventory", "item", user?.id, itemId],
    enabled: Boolean(user?.id),
    // Only the collector's own records open here, even for an admin.
    queryFn: async () => {
      const record = await base44.entities.InventoryItem.get(itemId);
      return record && record.created_by_id === user.id ? record : null;
    },
  });

  useEffect(() => {
    if (!item?.photo_uri || item?.image_url) return undefined;
    let cancelled = false;
    base44.integrations.Core.CreateFileSignedUrl({ file_uri: item.photo_uri, expires_in: 900 })
      .then((result) => {
        if (!cancelled) setSignedPhoto(result?.signed_url || null);
      })
      .catch(() => {
        if (!cancelled) setSignedPhoto(null);
      });
    return () => {
      cancelled = true;
    };
  }, [item?.photo_uri, item?.image_url]);

  const { data: events = [] } = useQuery({
    queryKey: ["inventory", "events", itemId],
    queryFn: async () => {
      const page = await base44.entities.InventoryEvent.filter(
        { inventory_item_id: itemId },
        { sort: "-created_date", limit: 20 }
      );
      return page.items || [];
    },
  });

  useEffect(() => {
    if (!item) return;
    setForm({
      title: item.title || "",
      condition: item.condition || "not_assessed",
      finish: item.finish || "",
      language: item.language || "",
      quantity: item.quantity || 1,
      status: item.status || "owned",
      // Stored in US dollars, edited in the collector's currency.
      purchase_price: item.purchase_price != null ? roundMoney(money.fromUsd(item.purchase_price)) : "",
      personal_value: item.personal_value != null ? roundMoney(money.fromUsd(item.personal_value)) : "",
      target_price: item.target_price != null ? roundMoney(money.fromUsd(item.target_price)) : "",
      notes: item.notes || "",
      tags: (item.tags || []).join(", "),
    });
  }, [item, money.currency]);

  const set = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  const save = async () => {
    setSaving(true);
    try {
      await base44.entities.InventoryItem.update(itemId, {
        title: form.title,
        condition: form.condition,
        finish: form.finish || null,
        language: form.language || null,
        quantity: Math.max(1, Number(form.quantity) || 1),
        status: form.status,
        purchase_price: money.toUsd(form.purchase_price),
        purchase_currency: "USD",
        personal_value: money.toUsd(form.personal_value),
        target_price: form.status === "wishlist" ? money.toUsd(form.target_price) : item.target_price ?? null,
        notes: form.notes || null,
        tags: form.tags
          ? form.tags.split(",").map((tag) => tag.trim()).filter(Boolean)
          : [],
      });
      await base44.entities.InventoryEvent.create({
        inventory_item_id: itemId,
        event_type: item.status !== form.status ? "status_changed" : "updated",
        from_status: item.status,
        to_status: form.status,
        note: "Edited from the item screen",
      });
      await queryClient.invalidateQueries({ queryKey: ["inventory"] });
      notify.saved("Item updated");
    } catch (err) {
      notify.error(err?.message || "Could not save this item");
    } finally {
      setSaving(false);
    }
  };

  const matchToCatalogue = async (card) => {
    const price = cardPrice(card);
    await base44.entities.InventoryItem.update(itemId, {
      catalog_source: "tcgdex",
      catalog_id: card.id,
      set_id: card.set?.id || null,
      set_name: card.set?.name || null,
      set_series: card.set?.series || null,
      set_release_date: card.set?.releaseDate || null,
      set_total: card.set?.total ?? null,
      card_number: card.number || null,
      rarity: card.rarity || null,
      artist: card.artist || null,
      image_url: card.images?.small || null,
      market_value: price?.market ?? null,
      market_value_source: price ? priceSourceLabel(price) : null,
      market_value_updated: price?.updatedAt || null,
      verification: "verified",
      confidence: "matched",
    });
    await base44.entities.InventoryEvent.create({
      inventory_item_id: itemId,
      event_type: "updated",
      note: `Matched to catalogue record ${card.name}`,
    });
    await queryClient.invalidateQueries({ queryKey: ["inventory"] });
    notify.saved("Matched to the catalogue");
  };

  const openProduct = async () => {
    const session = await base44.entities.OpeningSession.create({
      product_inventory_id: itemId,
      product_title: item.title,
      product_catalog_id: item.catalog_id || null,
      set_id: item.set_id || null,
      set_name: item.set_name || null,
      sealed_quantity: 1,
      packs_opened: 0,
      purchase_cost: item.purchase_price ?? null,
      status: "active",
    });
    navigate({ to: "/opening/$sessionId", params: { sessionId: session.id } });
  };

  const remove = async () => {
    await base44.entities.InventoryItem.delete(itemId);
    await queryClient.invalidateQueries({ queryKey: ["inventory"] });
    notify.saved("Item removed");
    navigate({ to: "/collection" });
  };

  if (isPending || (item && !form)) {
    return <div className="h-72 animate-pulse rounded-[26px] bg-[var(--line)]" />;
  }

  if (!item) {
    return (
      <EmptyState
        title="Item not found"
        action={
          <GlassButton as={Link} to="/collection">
            Back to collection
          </GlassButton>
        }
      />
    );
  }

  const marketValue = item.market_value;
  const source = item.market_value_source;

  return (
    <div className="animate-fade-up">
      <Link
        to="/collection"
        className="focus-ring mb-5 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-soft hover:text-ink"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Collection
      </Link>

      <div className="grid gap-5 sm:grid-cols-[180px_1fr]">
        <CardArt
          src={item.image_url || signedPhoto}
          alt={item.title}
          ratio={item.object_type === "sealed_product" ? "aspect-square" : "aspect-[5/7]"}
          className="w-full max-w-[200px]"
        />

        <div className="min-w-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="eyebrow">
                {OBJECT_TYPES.find((type) => type.value === item.object_type)?.label || "Item"}
                {item.verification === "unverified" ? " · unverified" : ""}
              </p>
              <h1 className="mt-1 text-[22px] font-semibold leading-tight text-ink">{item.title}</h1>
              <p className="mt-1 text-[12px] text-ink-soft">
                {item.set_name || "No set recorded"}
                {item.card_number ? ` · ${item.card_number}` : ""}
                {item.rarity ? ` · ${item.rarity}` : ""}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <p className="eyebrow">Market</p>
              <p className="mt-1 text-[15px] font-semibold text-ink">
                {marketValue != null ? money.format(marketValue) : "Unpriced"}
              </p>
              {source ? <p className="mt-0.5 text-[10.5px] text-ink-muted">{source}</p> : null}
            </div>
            <div>
              <p className="eyebrow">Your value</p>
              <p className="mt-1 text-[15px] font-semibold text-ink">
                {item.personal_value != null ? money.format(item.personal_value) : "—"}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {item.object_type === "sealed_product" ? (
              <GlassButton onClick={openProduct}>
                <PackageOpen className="h-4 w-4" /> Open this product
              </GlassButton>
            ) : null}
            {item.verification === "unverified" ? (
              <GlassButton variant="glass" onClick={() => setPickerOpen(true)}>
                <Link2 className="h-4 w-4" /> Match to catalogue
              </GlassButton>
            ) : item.catalog_id ? (
              <GlassButton as={Link} to="/cards/$cardId" params={{ cardId: item.catalog_id }} variant="glass">
                View catalogue record
              </GlassButton>
            ) : null}
            <GlassButton variant="danger" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="h-4 w-4" /> Remove
            </GlassButton>
          </div>
        </div>
      </div>

      <GlassSurface className="mt-6 p-5">
        <p className="eyebrow mb-3">Details</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="eyebrow mb-1 block">Name</span>
            <input
              value={form.title}
              onChange={(event) => set({ title: event.target.value })}
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-3 py-2 text-[13.5px] text-ink"
            />
          </label>
          <label className="block">
            <span className="eyebrow mb-1 block">Condition</span>
            <select
              value={form.condition}
              onChange={(event) => set({ condition: event.target.value })}
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[13px] text-ink"
            >
              {CONDITIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="eyebrow mb-1 block">Finish</span>
            <select
              value={form.finish}
              onChange={(event) => set({ finish: event.target.value })}
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[13px] text-ink"
            >
              <option value="">Not set</option>
              {FINISHES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="eyebrow mb-1 block">Quantity</span>
            <input
              type="number"
              min="1"
              value={form.quantity}
              onChange={(event) => set({ quantity: event.target.value })}
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[13px] text-ink"
            />
          </label>
          <label className="block">
            <span className="eyebrow mb-1 block">Status</span>
            <select
              value={form.status}
              onChange={(event) => set({ status: event.target.value })}
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[13px] text-ink"
            >
              {STATUSES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="eyebrow mb-1 block">Purchase price ({money.currency})</span>
            <input
              type="number"
              step="0.01"
              value={form.purchase_price}
              onChange={(event) => set({ purchase_price: event.target.value })}
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[13px] text-ink"
            />
          </label>
          {form.status === "wishlist" ? (
            <label className="block">
              <span className="eyebrow mb-1 block">Most you'd pay ({money.currency})</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.target_price}
                onChange={(event) => set({ target_price: event.target.value })}
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[13px] text-ink"
              />
            </label>
          ) : null}
          <label className="block">
            <span className="eyebrow mb-1 block">Your value ({money.currency})</span>
            <input
              type="number"
              step="0.01"
              value={form.personal_value}
              onChange={(event) => set({ personal_value: event.target.value })}
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[13px] text-ink"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="eyebrow mb-1 block">Tags</span>
            <input
              value={form.tags}
              onChange={(event) => set({ tags: event.target.value })}
              placeholder="Comma separated"
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-3 py-2 text-[13px] text-ink placeholder:text-ink-muted"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="eyebrow mb-1 block">Notes</span>
            <textarea
              value={form.notes}
              onChange={(event) => set({ notes: event.target.value })}
              rows={2}
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-3 py-2 text-[13px] text-ink"
            />
          </label>
        </div>
        <GlassButton className="mt-4 w-full" onClick={save} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {saving ? "Saving…" : "Save changes"}
        </GlassButton>
      </GlassSurface>

      <GlassSurface className="mt-4 p-5">
        <p className="eyebrow mb-3">History</p>
        {events.length ? (
          <ul className="space-y-2">
            {events.map((event) => (
              <li key={event.id} className="flex items-start justify-between gap-3 text-[12px]">
                <span className="min-w-0">
                  <span className="block font-medium text-ink">{event.event_type.replace(/_/g, " ")}</span>
                  {event.note ? <span className="block text-[11px] text-ink-muted">{event.note}</span> : null}
                </span>
                <span className="shrink-0 text-[10.5px] text-ink-muted">{formatDate(event.created_date)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[12px] text-ink-soft">No changes recorded yet.</p>
        )}
      </GlassSurface>

      <CandidatePicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        title="Match to a catalogue card"
        initialTerm={item.title}
        onPick={matchToCatalogue}
      />

      <GlassModal
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Remove this item?"
        description="It leaves your active inventory. Records from an opening session stay in that session's history."
        footer={
          <>
            <GlassButton variant="outline" onClick={() => setConfirmDelete(false)}>
              Keep it
            </GlassButton>
            <GlassButton variant="danger" onClick={remove}>
              Remove
            </GlassButton>
          </>
        }
      />
    </div>
  );
}