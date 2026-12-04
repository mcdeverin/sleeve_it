import { useState } from "react";
import GlassBottomSheet from "@/components/glass/GlassBottomSheet";
import GlassButton from "@/components/glass/GlassButton";
import { CONDITIONS, OBJECT_TYPES } from "@/lib/format";

const EMPTY = {
  title: "",
  object_type: "raw_card",
  set_name: "",
  card_number: "",
  language: "",
  variant_note: "",
  quantity: 1,
  condition: "not_assessed",
  purchase_price: "",
  personal_value: "",
  notes: "",
};

export default function ItemFormSheet({ open, onOpenChange, onSave, initial = {}, title = "Add an item" }) {
  const [form, setForm] = useState({ ...EMPTY, ...initial });
  const [saving, setSaving] = useState(false);

  const set = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  const submit = async () => {
    if (!form.title.trim()) return;
    setSaving(true);
    try {
      await onSave({
        title: form.title.trim(),
        object_type: form.object_type,
        set_name: form.set_name || null,
        card_number: form.card_number || null,
        language: form.language || null,
        variant_note: form.variant_note || null,
        quantity: Math.max(1, Number(form.quantity) || 1),
        condition: form.condition,
        purchase_price: form.purchase_price === "" ? null : Number(form.purchase_price),
        personal_value: form.personal_value === "" ? null : Number(form.personal_value),
        notes: form.notes || null,
      });
      setForm(EMPTY);
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassBottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description="Saved as an unverified custom record. Only the name is required."
      footer={
        <GlassButton className="w-full" onClick={submit} disabled={saving || !form.title.trim()}>
          {saving ? "Saving…" : "Save item"}
        </GlassButton>
      }
    >
      <div className="space-y-3">
        <label className="block">
          <span className="eyebrow mb-1 block">Name</span>
          <input
            value={form.title}
            onChange={(event) => set({ title: event.target.value })}
            placeholder="What is it?"
            className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-3 py-2.5 text-[14px] text-ink placeholder:text-ink-muted"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="eyebrow mb-1 block">Object type</span>
            <select
              value={form.object_type}
              onChange={(event) => set({ object_type: event.target.value })}
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2.5 text-[13px] text-ink"
            >
              {OBJECT_TYPES.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="eyebrow mb-1 block">Condition</span>
            <select
              value={form.condition}
              onChange={(event) => set({ condition: event.target.value })}
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2.5 text-[13px] text-ink"
            >
              {CONDITIONS.map((condition) => (
                <option key={condition.value} value={condition.value}>
                  {condition.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="eyebrow mb-1 block">Set</span>
            <input
              value={form.set_name}
              onChange={(event) => set({ set_name: event.target.value })}
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2.5 text-[13px] text-ink"
            />
          </label>
          <label className="block">
            <span className="eyebrow mb-1 block">Number</span>
            <input
              value={form.card_number}
              onChange={(event) => set({ card_number: event.target.value })}
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2.5 text-[13px] text-ink"
            />
          </label>
          <label className="block">
            <span className="eyebrow mb-1 block">Quantity</span>
            <input
              type="number"
              min="1"
              value={form.quantity}
              onChange={(event) => set({ quantity: event.target.value })}
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2.5 text-[13px] text-ink"
            />
          </label>
          <label className="block">
            <span className="eyebrow mb-1 block">Language</span>
            <input
              value={form.language}
              onChange={(event) => set({ language: event.target.value })}
              placeholder="English"
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2.5 text-[13px] text-ink placeholder:text-ink-muted"
            />
          </label>
          <label className="block">
            <span className="eyebrow mb-1 block">Paid</span>
            <input
              type="number"
              step="0.01"
              value={form.purchase_price}
              onChange={(event) => set({ purchase_price: event.target.value })}
              placeholder="—"
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2.5 text-[13px] text-ink placeholder:text-ink-muted"
            />
          </label>
          <label className="block">
            <span className="eyebrow mb-1 block">Your value</span>
            <input
              type="number"
              step="0.01"
              value={form.personal_value}
              onChange={(event) => set({ personal_value: event.target.value })}
              placeholder="—"
              className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2.5 text-[13px] text-ink placeholder:text-ink-muted"
            />
          </label>
        </div>

        <label className="block">
          <span className="eyebrow mb-1 block">Notes</span>
          <textarea
            value={form.notes}
            onChange={(event) => set({ notes: event.target.value })}
            rows={2}
            className="w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-3 py-2.5 text-[13px] text-ink"
          />
        </label>
      </div>
    </GlassBottomSheet>
  );
}