import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, Plus, ShieldAlert, X } from "lucide-react";
import GlassSurface from "@/components/glass/GlassSurface";
import GlassButton from "@/components/glass/GlassButton";
import GlassBottomSheet from "@/components/glass/GlassBottomSheet";
import GlassSegmentedControl from "@/components/glass/GlassSegmentedControl";
import GlassToolbar from "@/components/glass/GlassToolbar";
import EmptyState from "@/components/common/EmptyState";
import { notify } from "@/components/glass/GlassToast";
import { getCatalogueStatus } from "@/lib/server-fns";
import { PRODUCT_TYPES, formatDate, productTypeLabel } from "@/lib/format";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";

export const Route = createFileRoute("/_authed/admin")({
  component: AdminPage,
});

const EMPTY_PRODUCT = {
  name: "",
  product_type: "elite_trainer_box",
  set_names: "",
  set_ids: "",
  pack_count: "",
  barcode: "",
  retail_price: "",
  image_url: "",
  description: "",
  promo_cards: "",
  accessories: "",
  pokemon_center_exclusive: false,
  status: "published",
};

const EMPTY_RATE = {
  set_id: "",
  set_name: "",
  rarity: "",
  probability: "",
  sample_size: "",
  source: "",
  methodology: "",
  limitations: "",
  observed_at: "",
};

function AdminPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const statusFn = useServerFn(getCatalogueStatus);
  const [tab, setTab] = useState("products");
  const [productForm, setProductForm] = useState(null);
  const [rateForm, setRateForm] = useState(null);
  const [saving, setSaving] = useState(false);

  const isAdmin = user?.role === "admin";

  const { data: provider } = useQuery({
    queryKey: ["catalogue", "status"],
    enabled: isAdmin,
    queryFn: () => statusFn(),
  });

  const { data: products = [] } = useQuery({
    queryKey: ["admin", "products"],
    enabled: isAdmin,
    queryFn: async () => {
      const page = await base44.entities.CatalogProduct.list({ sort: "-created_date", limit: 100 });
      return page.items || [];
    },
  });

  const { data: rates = [] } = useQuery({
    queryKey: ["admin", "pull-rates"],
    enabled: isAdmin,
    queryFn: async () => {
      const page = await base44.entities.PullRateObservation.list({ sort: "-created_date", limit: 100 });
      return page.items || [];
    },
  });

  const { data: corrections = [] } = useQuery({
    queryKey: ["admin", "corrections"],
    enabled: isAdmin,
    queryFn: async () => {
      const page = await base44.entities.CatalogCorrection.list({ sort: "-created_date", limit: 100 });
      return page.items || [];
    },
  });

  if (!isAdmin) {
    return (
      <div>
        <GlassToolbar eyebrow="Administration" title="Catalogue" />
        <EmptyState
          icon={ShieldAlert}
          title="Administrators only"
          description="Catalogue management is limited to workspace administrators."
          action={
            <GlassButton as={Link} to="/">
              Back home
            </GlassButton>
          }
        />
      </div>
    );
  }

  const saveProduct = async () => {
    setSaving(true);
    try {
      const payload = {
        name: productForm.name.trim(),
        product_type: productForm.product_type,
        set_names: productForm.set_names ? productForm.set_names.split(",").map((s) => s.trim()).filter(Boolean) : [],
        set_ids: productForm.set_ids ? productForm.set_ids.split(",").map((s) => s.trim()).filter(Boolean) : [],
        pack_count: productForm.pack_count ? Number(productForm.pack_count) : null,
        barcode: productForm.barcode || null,
        retail_price: productForm.retail_price ? Number(productForm.retail_price) : null,
        retail_currency: "USD",
        image_url: productForm.image_url || null,
        description: productForm.description || null,
        promo_cards: productForm.promo_cards ? productForm.promo_cards.split(",").map((s) => s.trim()).filter(Boolean) : [],
        accessories: productForm.accessories ? productForm.accessories.split(",").map((s) => s.trim()).filter(Boolean) : [],
        pokemon_center_exclusive: Boolean(productForm.pokemon_center_exclusive),
        status: productForm.status,
        source: "manual",
      };
      if (productForm.id) await base44.entities.CatalogProduct.update(productForm.id, payload);
      else await base44.entities.CatalogProduct.create(payload);
      await queryClient.invalidateQueries({ queryKey: ["admin", "products"] });
      await queryClient.invalidateQueries({ queryKey: ["catalogue", "products"] });
      setProductForm(null);
      notify.saved("Product saved");
    } catch (err) {
      notify.error(err?.message || "Could not save the product");
    } finally {
      setSaving(false);
    }
  };

  const saveRate = async () => {
    setSaving(true);
    try {
      await base44.entities.PullRateObservation.create({
        set_id: rateForm.set_id.trim(),
        set_name: rateForm.set_name || null,
        rarity: rateForm.rarity || null,
        probability: Number(rateForm.probability) / 100,
        sample_size: rateForm.sample_size ? Number(rateForm.sample_size) : null,
        source: rateForm.source.trim(),
        methodology: rateForm.methodology || null,
        limitations: rateForm.limitations || null,
        observed_at: rateForm.observed_at || null,
      });
      await queryClient.invalidateQueries({ queryKey: ["admin", "pull-rates"] });
      setRateForm(null);
      notify.saved("Pull-rate observation saved");
    } catch (err) {
      notify.error(err?.message || "Could not save the observation");
    } finally {
      setSaving(false);
    }
  };

  const reviewCorrection = async (correction, status) => {
    await base44.entities.CatalogCorrection.update(correction.id, { status });
    await queryClient.invalidateQueries({ queryKey: ["admin", "corrections"] });
    notify.saved(status === "approved" ? "Correction approved" : "Correction rejected");
  };

  return (
    <div className="animate-fade-up">
      <GlassToolbar
        eyebrow="Administration"
        title="Catalogue"
        subtitle="Shared catalogue data. Changes here are visible to every collector."
      />

      <GlassSegmentedControl
        value={tab}
        onChange={setTab}
        compact
        options={[
          { value: "products", label: "Products" },
          { value: "rates", label: "Pull rates" },
          { value: "corrections", label: "Corrections" },
          { value: "providers", label: "Providers" },
        ]}
      />

      {tab === "products" ? (
        <section className="mt-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[12.5px] text-ink-soft">{products.length} sealed products</p>
            <GlassButton size="sm" onClick={() => setProductForm({ ...EMPTY_PRODUCT })}>
              <Plus className="h-3.5 w-3.5" /> New product
            </GlassButton>
          </div>
          {products.length ? (
            <ul className="divide-y divide-[var(--line)]">
              {products.map((product) => (
                <li key={product.id}>
                  <button
                    type="button"
                    onClick={() =>
                      setProductForm({
                        ...EMPTY_PRODUCT,
                        ...product,
                        set_names: (product.set_names || []).join(", "),
                        set_ids: (product.set_ids || []).join(", "),
                        promo_cards: (product.promo_cards || []).join(", "),
                        accessories: (product.accessories || []).join(", "),
                        pack_count: product.pack_count ?? "",
                        retail_price: product.retail_price ?? "",
                      })
                    }
                    className="focus-ring flex w-full items-center justify-between gap-3 py-3 text-left"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[12.5px] font-semibold text-ink">{product.name}</span>
                      <span className="block truncate text-[11px] text-ink-muted">
                        {productTypeLabel(product.product_type) || product.product_type} ·{" "}
                        {(product.set_names || []).join(", ") || "no expansion"}
                      </span>
                    </span>
                    <span className="shrink-0 text-[10.5px] uppercase tracking-wide text-ink-muted">
                      {product.status}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="No sealed products"
              description="Add a product so collectors can identify it by barcode and see verified contents."
            />
          )}
        </section>
      ) : null}

      {tab === "rates" ? (
        <section className="mt-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[12.5px] text-ink-soft">{rates.length} published observations</p>
            <GlassButton size="sm" onClick={() => setRateForm({ ...EMPTY_RATE })}>
              <Plus className="h-3.5 w-3.5" /> New observation
            </GlassButton>
          </div>
          {rates.length ? (
            <ul className="divide-y divide-[var(--line)]">
              {rates.map((rate) => (
                <li key={rate.id} className="py-2.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-semibold text-ink">
                      {rate.set_name || rate.set_id} · {rate.rarity || rate.card_ref}
                    </span>
                    <span className="text-ink-soft">{(rate.probability * 100).toFixed(2)}%</span>
                  </div>
                  <p className="mt-0.5 text-[10.5px] text-ink-muted">
                    {rate.source}
                    {rate.sample_size ? ` · ${rate.sample_size} packs` : ""}
                    {rate.observed_at ? ` · ${formatDate(rate.observed_at)}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="No pull-rate data"
              description="Products without published observations show “Pull-rate data unavailable” rather than a guess."
            />
          )}
        </section>
      ) : null}

      {tab === "corrections" ? (
        <section className="mt-4">
          {corrections.length ? (
            <ul className="space-y-2">
              {corrections.map((correction) => (
                <li key={correction.id}>
                  <GlassSurface tone="quiet" className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[12.5px] font-semibold text-ink">
                          {correction.catalog_type} · {correction.catalog_ref}
                        </p>
                        <p className="mt-1 break-words text-[11px] text-ink-muted">
                          {JSON.stringify(correction.field_changes || {})}
                        </p>
                        {correction.evidence ? (
                          <p className="mt-1 text-[11px] text-ink-soft">{correction.evidence}</p>
                        ) : null}
                      </div>
                      <span className="shrink-0 rounded-full bg-[var(--line)] px-2 py-0.5 text-[10px] font-bold uppercase text-ink-soft">
                        {correction.status}
                      </span>
                    </div>
                    {correction.status === "pending" ? (
                      <div className="mt-3 flex gap-2">
                        <GlassButton size="sm" onClick={() => reviewCorrection(correction, "approved")}>
                          <Check className="h-3.5 w-3.5" /> Approve
                        </GlassButton>
                        <GlassButton size="sm" variant="outline" onClick={() => reviewCorrection(correction, "rejected")}>
                          <X className="h-3.5 w-3.5" /> Reject
                        </GlassButton>
                      </div>
                    ) : null}
                  </GlassSurface>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="No corrections submitted"
              description="Collector corrections arrive here for review before they touch shared catalogue data."
            />
          )}
        </section>
      ) : null}

      {tab === "providers" ? (
        <section className="mt-4 space-y-3">
          <GlassSurface className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-[13px] font-semibold text-ink">{provider?.provider || "Catalogue provider"}</p>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                  provider?.configured ? "bg-positive/15 text-positive" : "bg-warning/15 text-warning"
                }`}
              >
                {provider?.configured ? "Ready" : "Limited"}
              </span>
            </div>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-soft">{provider?.note}</p>
            <p className="mt-1.5 text-[11px] text-ink-muted">{provider?.covers}</p>
          </GlassSurface>
          <GlassSurface className="p-5">
            <p className="text-[13px] font-semibold text-ink">Not yet connected</p>
            <ul className="mt-2 space-y-1.5 text-[11.5px] leading-relaxed text-ink-soft">
              <li>· Grading-company certification lookup (PSA, CGC, Beckett) requires provider credentials.</li>
              <li>· Sealed-product pricing requires a licensed sealed market source.</li>
              <li>· Receipt parsing and pull-rate ingestion run on catalogue-team data, not on guesses.</li>
            </ul>
          </GlassSurface>
        </section>
      ) : null}

      <GlassBottomSheet
        open={Boolean(productForm)}
        onOpenChange={(open) => setProductForm(open ? productForm : null)}
        title={productForm?.id ? "Edit product" : "New sealed product"}
        description="Only verified facts. Leave anything you do not know empty."
        footer={
          <GlassButton className="w-full" onClick={saveProduct} disabled={saving || !productForm?.name?.trim()}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {saving ? "Saving…" : "Save product"}
          </GlassButton>
        }
      >
        {productForm ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="eyebrow mb-1 block">Name</span>
              <input
                value={productForm.name}
                onChange={(event) => setProductForm({ ...productForm, name: event.target.value })}
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-3 py-2 text-[13px] text-ink"
              />
            </label>
            <label className="block">
              <span className="eyebrow mb-1 block">Type</span>
              <select
                value={productForm.product_type}
                onChange={(event) => setProductForm({ ...productForm, product_type: event.target.value })}
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[12.5px] text-ink"
              >
                {PRODUCT_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="eyebrow mb-1 block">Booster packs</span>
              <input
                type="number"
                value={productForm.pack_count}
                onChange={(event) => setProductForm({ ...productForm, pack_count: event.target.value })}
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[12.5px] text-ink"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="eyebrow mb-1 block">Expansion names (comma separated)</span>
              <input
                value={productForm.set_names}
                onChange={(event) => setProductForm({ ...productForm, set_names: event.target.value })}
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-3 py-2 text-[12.5px] text-ink"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="eyebrow mb-1 block">Catalogue set ids (comma separated)</span>
              <input
                value={productForm.set_ids}
                onChange={(event) => setProductForm({ ...productForm, set_ids: event.target.value })}
                placeholder="sv03.5"
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-3 py-2 text-[12.5px] text-ink placeholder:text-ink-muted"
              />
            </label>
            <label className="block">
              <span className="eyebrow mb-1 block">Barcode</span>
              <input
                value={productForm.barcode}
                onChange={(event) => setProductForm({ ...productForm, barcode: event.target.value })}
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[12.5px] text-ink"
              />
            </label>
            <label className="block">
              <span className="eyebrow mb-1 block">Retail price (USD)</span>
              <input
                type="number"
                step="0.01"
                value={productForm.retail_price}
                onChange={(event) => setProductForm({ ...productForm, retail_price: event.target.value })}
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[12.5px] text-ink"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="eyebrow mb-1 block">Image URL</span>
              <input
                value={productForm.image_url}
                onChange={(event) => setProductForm({ ...productForm, image_url: event.target.value })}
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-3 py-2 text-[12.5px] text-ink"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="eyebrow mb-1 block">Promo cards (comma separated)</span>
              <input
                value={productForm.promo_cards}
                onChange={(event) => setProductForm({ ...productForm, promo_cards: event.target.value })}
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-3 py-2 text-[12.5px] text-ink"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="eyebrow mb-1 block">Accessories (comma separated)</span>
              <input
                value={productForm.accessories}
                onChange={(event) => setProductForm({ ...productForm, accessories: event.target.value })}
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-3 py-2 text-[12.5px] text-ink"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="eyebrow mb-1 block">Description</span>
              <textarea
                rows={2}
                value={productForm.description}
                onChange={(event) => setProductForm({ ...productForm, description: event.target.value })}
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-3 py-2 text-[12.5px] text-ink"
              />
            </label>
            <label className="flex items-center gap-2 sm:col-span-2">
              <input
                type="checkbox"
                checked={Boolean(productForm.pokemon_center_exclusive)}
                onChange={(event) =>
                  setProductForm({ ...productForm, pokemon_center_exclusive: event.target.checked })
                }
                className="h-4 w-4 accent-[var(--brand-deep)]"
              />
              <span className="text-[12px] text-ink-soft">Pokémon Center exclusive</span>
            </label>
            <label className="block sm:col-span-2">
              <span className="eyebrow mb-1 block">Status</span>
              <select
                value={productForm.status}
                onChange={(event) => setProductForm({ ...productForm, status: event.target.value })}
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[12.5px] text-ink"
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </label>
          </div>
        ) : null}
      </GlassBottomSheet>

      <GlassBottomSheet
        open={Boolean(rateForm)}
        onOpenChange={(open) => setRateForm(open ? rateForm : null)}
        title="New pull-rate observation"
        description="Only publish rates from a real, documented sample."
        footer={
          <GlassButton
            className="w-full"
            onClick={saveRate}
            disabled={saving || !rateForm?.set_id?.trim() || !rateForm?.source?.trim() || !rateForm?.probability}
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {saving ? "Saving…" : "Save observation"}
          </GlassButton>
        }
      >
        {rateForm ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="eyebrow mb-1 block">Set id</span>
              <input
                value={rateForm.set_id}
                onChange={(event) => setRateForm({ ...rateForm, set_id: event.target.value })}
                placeholder="sv03.5"
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[12.5px] text-ink"
              />
            </label>
            <label className="block">
              <span className="eyebrow mb-1 block">Set name</span>
              <input
                value={rateForm.set_name}
                onChange={(event) => setRateForm({ ...rateForm, set_name: event.target.value })}
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[12.5px] text-ink"
              />
            </label>
            <label className="block">
              <span className="eyebrow mb-1 block">Rarity</span>
              <input
                value={rateForm.rarity}
                onChange={(event) => setRateForm({ ...rateForm, rarity: event.target.value })}
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[12.5px] text-ink"
              />
            </label>
            <label className="block">
              <span className="eyebrow mb-1 block">Probability (%)</span>
              <input
                type="number"
                step="0.01"
                value={rateForm.probability}
                onChange={(event) => setRateForm({ ...rateForm, probability: event.target.value })}
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[12.5px] text-ink"
              />
            </label>
            <label className="block">
              <span className="eyebrow mb-1 block">Sample size</span>
              <input
                type="number"
                value={rateForm.sample_size}
                onChange={(event) => setRateForm({ ...rateForm, sample_size: event.target.value })}
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[12.5px] text-ink"
              />
            </label>
            <label className="block">
              <span className="eyebrow mb-1 block">Observation date</span>
              <input
                type="date"
                value={rateForm.observed_at}
                onChange={(event) => setRateForm({ ...rateForm, observed_at: event.target.value })}
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[12.5px] text-ink"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="eyebrow mb-1 block">Source</span>
              <input
                value={rateForm.source}
                onChange={(event) => setRateForm({ ...rateForm, source: event.target.value })}
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-3 py-2 text-[12.5px] text-ink"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="eyebrow mb-1 block">Methodology</span>
              <textarea
                rows={2}
                value={rateForm.methodology}
                onChange={(event) => setRateForm({ ...rateForm, methodology: event.target.value })}
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-3 py-2 text-[12.5px] text-ink"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="eyebrow mb-1 block">Limitations</span>
              <textarea
                rows={2}
                value={rateForm.limitations}
                onChange={(event) => setRateForm({ ...rateForm, limitations: event.target.value })}
                className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-3 py-2 text-[12.5px] text-ink"
              />
            </label>
          </div>
        ) : null}
      </GlassBottomSheet>

      <p className="mt-6 text-[10.5px] leading-relaxed text-ink-muted">
        Merging duplicate catalogue records is handled by the catalogue team so no collector inventory is
        re-pointed without review. {products.length ? `${products.length} products and ${rates.length} rate observations are live.` : ""}
      </p>
    </div>
  );
}