import { Link } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import GlassSurface from "@/components/glass/GlassSurface";
import GlassButton from "@/components/glass/GlassButton";
import { Switch } from "@/components/ui/switch";

const THRESHOLDS = [10, 15, 25, 40];

function ToggleRow({ label, description, checked, onChange, disabled }) {
  return (
    <div className="flex items-start justify-between gap-4 border-t border-[var(--line)] pt-3 first:border-t-0 first:pt-0">
      <div className="min-w-0">
        <p className="text-[13px] font-semibold text-ink">{label}</p>
        <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-soft">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} className="mt-0.5" />
    </div>
  );
}

export default function NotificationSettings({ form, set, onSave, saving }) {
  const valueAlerts = form.notify_new_releases || form.notify_value_changes;

  return (
    <GlassSurface className="mt-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">Alerts</p>
          <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">
            A daily check of new set releases and market moves on the cards you own.
          </p>
        </div>
        <GlassButton as={Link} to="/notifications" variant="glass" size="sm">
          Inbox
        </GlassButton>
      </div>

      <div className="mt-4 space-y-3">
        <ToggleRow
          label="New set releases"
          description="When a set launches or is about to, with a link to its checklist."
          checked={form.notify_new_releases}
          onChange={(value) => set({ notify_new_releases: value })}
        />
        <ToggleRow
          label="Major value moves"
          description="When a card you own moves sharply at market, up or down."
          checked={form.notify_value_changes}
          onChange={(value) => set({ notify_value_changes: value })}
        />
        <ToggleRow
          label="Push to your phone"
          description="Needs the iOS or Android app build. In-app alerts work without it."
          checked={form.notify_push}
          onChange={(value) => set({ notify_push: value })}
          disabled={!valueAlerts}
        />
      </div>

      <label className="mt-4 block">
        <span className="eyebrow mb-1 block">Tell me when a card moves at least</span>
        <select
          value={form.value_alert_percent}
          onChange={(event) => set({ value_alert_percent: Number(event.target.value) })}
          disabled={!form.notify_value_changes}
          className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[13px] text-ink disabled:opacity-50"
        >
          {THRESHOLDS.map((percent) => (
            <option key={percent} value={percent}>
              {percent}%
            </option>
          ))}
        </select>
      </label>

      <GlassButton className="mt-4 w-full" variant="outline" onClick={onSave} disabled={saving}>
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {saving ? "Saving…" : "Save alerts"}
      </GlassButton>
    </GlassSurface>
  );
}