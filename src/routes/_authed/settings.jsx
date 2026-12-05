import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Download, LogOut, Loader2, Monitor, Moon, Shield, Sun, Trash2, Upload } from "lucide-react";
import GlassSurface from "@/components/glass/GlassSurface";
import GlassButton from "@/components/glass/GlassButton";
import GlassModal from "@/components/glass/GlassModal";
import GlassToolbar from "@/components/glass/GlassToolbar";
import NotificationSettings from "@/components/settings/NotificationSettings";
import { notify } from "@/components/glass/GlassToast";
import { useAuth } from "@/lib/AuthContext";
import { useInventory, useUserProfile } from "@/hooks/useInventory";
import { useTheme } from "@/lib/theme";
import { itemValue } from "@/lib/format";
import { base44 } from "@/api/base44Client";
import { APP } from "@/config/app";
import { CURRENCIES, isSupportedCurrency } from "@/lib/money";
import { useMoney } from "@/lib/MoneyContext";
import { COMPLETION_RULES, DEFAULT_COMPLETION_RULE, isCompletionRule } from "@/lib/collection-rules";
import { allInventory, deleteAllMine } from "@/lib/inventory-client";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/settings")({
  component: SettingsPage,
});

const THEMES = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function toCsv(items) {
  const header = [
    "title",
    "object_type",
    "set_name",
    "card_number",
    "rarity",
    "condition",
    "finish",
    "language",
    "quantity",
    "status",
    "purchase_price",
    "personal_value",
    "market_value",
    "catalog_id",
    "notes",
  ];
  const rows = items.map((item) =>
    header
      .map((key) => `"${String(item[key] ?? "").replace(/"/g, '""')}"`)
      .join(",")
  );
  return [header.join(","), ...rows].join("\n");
}

function SettingsPage() {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const money = useMoney();
  const queryClient = useQueryClient();
  const { data: profile } = useUserProfile();
  const { data: items = [] } = useInventory({}, { limit: 500 });
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [wiping, setWiping] = useState(false);

  useEffect(() => {
    setForm({
      display_name: profile?.display_name || user?.full_name || "",
      currency: isSupportedCurrency(profile?.currency) ? profile.currency : APP.currency,
      language: profile?.language || "en",
      time_zone: profile?.time_zone || "America/New_York",
      contribution_opt_in: Boolean(profile?.contribution_opt_in),
      notify_new_releases: profile?.notify_new_releases !== false,
      notify_value_changes: profile?.notify_value_changes !== false,
      notify_push: Boolean(profile?.notify_push),
      value_alert_percent: profile?.value_alert_percent || 15,
      set_completion_rule: isCompletionRule(profile?.set_completion_rule)
        ? profile.set_completion_rule
        : DEFAULT_COMPLETION_RULE,
    });
  }, [profile, user]);

  if (!form) return <div className="h-64 animate-pulse rounded-[26px] bg-[var(--line)]" />;

  const set = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  const save = async () => {
    setSaving(true);
    try {
      const payload = { ...form, onboarding_complete: true };
      if (profile?.id) await base44.entities.UserProfile.update(profile.id, payload);
      else await base44.entities.UserProfile.create(payload);
      money.rememberCurrency(form.currency);
      await queryClient.invalidateQueries({ queryKey: ["user-profile"] });
      await queryClient.invalidateQueries({ queryKey: ["inventory"] });
      notify.saved("Preferences saved");
    } catch (err) {
      notify.error(err?.message || "Could not save your preferences");
    } finally {
      setSaving(false);
    }
  };

  // Exports read every record, not just the first page shown on screen.
  const exportJson = async () => {
    try {
      const all = await allInventory(base44, user.id);
      download(
        "sleeve-it-collection.json",
        JSON.stringify({ exported_at: new Date().toISOString(), items: all }, null, 2),
        "application/json"
      );
      notify.saved(`${all.length} records exported`);
    } catch (err) {
      notify.error(err?.message || "Could not export your collection");
    }
  };

  const exportCsv = async () => {
    try {
      const all = await allInventory(base44, user.id);
      download("sleeve-it-collection.csv", toCsv(all), "text/csv");
      notify.saved(`${all.length} records exported`);
    } catch (err) {
      notify.error(err?.message || "Could not export your collection");
    }
  };

  const wipe = async () => {
    setWiping(true);
    try {
      // Only this collector's records: an admin's access rules reach everyone's.
      for (const entity of [
        base44.entities.InventoryItem,
        base44.entities.InventoryEvent,
        base44.entities.ScanDetection,
        base44.entities.ScanSession,
        base44.entities.OpeningPull,
        base44.entities.OpeningSession,
        base44.entities.CollectionFolder,
      ]) {
        await deleteAllMine(entity, user.id);
      }
      await queryClient.invalidateQueries({ queryKey: ["inventory"] });
      setConfirmWipe(false);
      notify.saved("Your collection data was deleted");
    } catch (err) {
      notify.error(err?.message || "Some records could not be deleted");
    } finally {
      setWiping(false);
    }
  };

  const totalValue = items.reduce((sum, item) => sum + itemValue(item), 0);

  return (
    <div className="animate-fade-up">
      <GlassToolbar eyebrow="Account" title="Settings" subtitle={user?.email} />

      <GlassSurface className="p-5">
        <p className="eyebrow mb-3">Preferences</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="eyebrow mb-1 block">Display name</span>
            <input
              value={form.display_name}
              onChange={(event) => set({ display_name: event.target.value })}
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-3 py-2 text-[13.5px] text-ink"
            />
          </label>
          <label className="block">
            <span className="eyebrow mb-1 block">Currency</span>
            <select
              value={form.currency}
              onChange={(event) => set({ currency: event.target.value })}
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[13px] text-ink"
            >
              {CURRENCIES.map((currency) => (
                <option key={currency.code} value={currency.code}>
                  {currency.code} · {currency.name}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-[10.5px] leading-relaxed text-ink-muted">
              Prices come from the US market and are converted at daily European Central Bank rates.
            </span>
          </label>
          <label className="block">
            <span className="eyebrow mb-1 block">Set progress counts</span>
            <select
              value={form.set_completion_rule}
              onChange={(event) => set({ set_completion_rule: event.target.value })}
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[13px] text-ink"
            >
              {COMPLETION_RULES.map((rule) => (
                <option key={rule.value} value={rule.value}>
                  {rule.label}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-[10.5px] leading-relaxed text-ink-muted">
              {(COMPLETION_RULES.find((rule) => rule.value === form.set_completion_rule) || COMPLETION_RULES[0]).hint}
            </span>
          </label>
          <label className="block">
            <span className="eyebrow mb-1 block">Language</span>
            <input
              value={form.language}
              onChange={(event) => set({ language: event.target.value })}
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[13px] text-ink"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="eyebrow mb-1 block">Time zone</span>
            <input
              value={form.time_zone}
              onChange={(event) => set({ time_zone: event.target.value })}
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[13px] text-ink"
            />
          </label>
        </div>

        <div className="mt-4">
          <p className="eyebrow mb-2">Appearance</p>
          <div className="flex gap-1.5">
            {THEMES.map((option) => {
              const Icon = option.icon;
              const active = theme === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setTheme(option.value)}
                  className={cn(
                    "focus-ring flex flex-1 items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-[12px] font-semibold transition-colors",
                    active
                      ? "border-transparent bg-brand-deep text-white"
                      : "border-[var(--line-strong)] text-ink-soft"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <label className="mt-4 flex items-start gap-2.5 rounded-xl bg-[var(--canvas-deep)] px-3 py-2.5">
          <input
            type="checkbox"
            checked={form.contribution_opt_in}
            onChange={(event) => set({ contribution_opt_in: event.target.checked })}
            className="mt-0.5 h-4 w-4 rounded border-[var(--line-strong)] accent-[var(--brand-deep)]"
          />
          <span className="text-[12px] leading-relaxed text-ink-soft">
            Share anonymised opening statistics and recognition corrections to improve the catalogue.
            Off by default. Your photographs are never used without this consent.
          </span>
        </label>

        <GlassButton className="mt-4 w-full" onClick={save} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {saving ? "Saving…" : "Save preferences"}
        </GlassButton>
      </GlassSurface>

      <NotificationSettings form={form} set={set} onSave={save} saving={saving} />

      <GlassSurface className="mt-4 p-5">
        <p className="eyebrow mb-1">Your data</p>
        <p className="text-[12px] leading-relaxed text-ink-soft">
          {items.length} records · {totalValue ? "valued" : "not yet valued"}. Export at any time; nothing is
          locked in.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <GlassButton variant="glass" onClick={exportCsv} disabled={!items.length}>
            <Download className="h-4 w-4" /> Export CSV
          </GlassButton>
          <GlassButton variant="glass" onClick={exportJson} disabled={!items.length}>
            <Download className="h-4 w-4" /> Export JSON
          </GlassButton>
          <GlassButton as={Link} to="/import" variant="outline">
            <Upload className="h-4 w-4" /> Import a collection
          </GlassButton>
          {user?.role === "admin" ? (
            <GlassButton as={Link} to="/admin" variant="outline">
              <Shield className="h-4 w-4" /> Catalogue admin
            </GlassButton>
          ) : null}
        </div>
      </GlassSurface>

      <GlassSurface className="mt-4 p-5">
        <p className="eyebrow mb-1">Account</p>
        <p className="text-[12px] text-ink-soft">{user?.email}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <GlassButton variant="outline" onClick={() => logout()}>
            <LogOut className="h-4 w-4" /> Sign out
          </GlassButton>
          <GlassButton variant="danger" onClick={() => setConfirmWipe(true)}>
            <Trash2 className="h-4 w-4" /> Delete my collection data
          </GlassButton>
        </div>
        <p className="mt-3 text-[10.5px] leading-relaxed text-ink-muted">
          Deleting removes your inventory, scans, purchases and opening sessions. To close the account
          itself, use the account controls in the app dashboard.
        </p>
      </GlassSurface>

      <p className="mt-6 text-[10.5px] leading-relaxed text-ink-muted">{APP.legal}</p>

      <GlassModal
        open={confirmWipe}
        onOpenChange={setConfirmWipe}
        title="Delete all collection data?"
        description="Every inventory item, scan, purchase and opening session you own is permanently removed. This cannot be undone."
        footer={
          <>
            <GlassButton variant="outline" onClick={() => setConfirmWipe(false)}>
              Cancel
            </GlassButton>
            <GlassButton variant="danger" onClick={wipe} disabled={wiping}>
              {wiping ? "Deleting…" : "Delete everything"}
            </GlassButton>
          </>
        }
      />
    </div>
  );
}