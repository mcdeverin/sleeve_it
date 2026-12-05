import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Check, Loader2, Plus, RotateCcw, Trash2 } from "lucide-react";
import GlassSurface from "@/components/glass/GlassSurface";
import GlassButton from "@/components/glass/GlassButton";
import GlassModal from "@/components/glass/GlassModal";
import CardArt from "@/components/common/CardArt";
import CandidatePicker from "@/components/scan/CandidatePicker";
import { notify } from "@/components/glass/GlassToast";
import { completeOpening, reverseOpening } from "@/lib/server-fns";
import { useMoney } from "@/lib/MoneyContext";
import { cardPrice } from "@/lib/catalog-client";
import { base44 } from "@/api/base44Client";

export const Route = createFileRoute("/_authed/opening/$sessionId")({
  component: OpeningSessionPage,
});

function OpeningSessionPage() {
  const money = useMoney();
  const { sessionId } = Route.useParams();
  const queryClient = useQueryClient();
  const complete = useServerFn(completeOpening);
  const reverse = useServerFn(reverseOpening);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(null);
  const [confirmReverse, setConfirmReverse] = useState(false);

  const { data: session, isLoading } = useQuery({
    queryKey: ["opening", sessionId],
    queryFn: () => base44.entities.OpeningSession.get(sessionId),
  });

  const { data: pulls = [] } = useQuery({
    queryKey: ["opening", sessionId, "pulls"],
    queryFn: async () => {
      const page = await base44.entities.OpeningPull.filter(
        { opening_session_id: sessionId },
        { sort: "-created_date", limit: 200 }
      );
      return page.items || [];
    },
  });

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["opening", sessionId] });
    await queryClient.invalidateQueries({ queryKey: ["inventory"] });
  };

  const addPull = async (card) => {
    await base44.entities.OpeningPull.create({
      opening_session_id: sessionId,
      catalog_id: card.id,
      card_title: card.name,
      set_id: card.set?.id || null,
      set_name: card.set?.name || null,
      card_number: card.number || null,
      rarity: card.rarity || null,
      image_url: card.images?.small || null,
      market_value: cardPrice(card)?.market ?? null,
      quantity: 1,
    });
    await refresh();
  };

  const removePull = async (id) => {
    await base44.entities.OpeningPull.delete(id);
    await refresh();
  };

  const runComplete = async () => {
    setBusy("complete");
    try {
      const result = await complete({ data: { sessionId } });
      await refresh();
      notify.saved(`${result.itemsAdded} cards added to your collection`);
    } catch (err) {
      notify.error(err?.message || "The session could not be completed");
    } finally {
      setBusy(null);
    }
  };

  const runReverse = async () => {
    setBusy("reverse");
    try {
      const result = await reverse({ data: { sessionId } });
      await refresh();
      setConfirmReverse(false);
      notify.saved(
        `Session reversed. ${result.restoredCards} cards archived${
          result.keptCards ? `; ${result.keptCards} already sold or traded were kept` : ""
        }.`
      );
    } catch (err) {
      notify.error(err?.message || "The session could not be reversed");
    } finally {
      setBusy(null);
    }
  };

  if (isLoading || !session) {
    return <div className="h-64 animate-pulse rounded-[26px] bg-[var(--line)]" />;
  }

  const pullValue = pulls.reduce((sum, pull) => sum + (pull.market_value || 0) * (pull.quantity || 1), 0);
  const pricedPulls = pulls.filter((pull) => pull.market_value != null).length;
  const isActive = session.status === "active";

  return (
    <div className="animate-fade-up">
      <Link
        to="/collection"
        className="focus-ring mb-5 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-soft hover:text-ink"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Collection
      </Link>

      <GlassSurface className="p-6">
        <p className="eyebrow">Opening session · {session.status}</p>
        <h1 className="mt-1.5 text-[22px] font-semibold leading-tight text-ink">
          {session.product_title || "Sealed product"}
        </h1>
        <p className="mt-1 text-[12px] text-ink-soft">
          {session.set_name || "Expansion not recorded"} · {session.sealed_quantity || 1} sealed unit
          {(session.sealed_quantity || 1) === 1 ? "" : "s"} being opened
        </p>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-[var(--canvas-deep)] px-3 py-2">
            <p className="text-[10px] uppercase tracking-[0.12em] text-ink-muted">Pulls</p>
            <p className="mt-0.5 text-[16px] font-semibold text-ink">
              {pulls.reduce((sum, pull) => sum + (pull.quantity || 1), 0)}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--canvas-deep)] px-3 py-2">
            <p className="text-[10px] uppercase tracking-[0.12em] text-ink-muted">Pull value</p>
            <p className="mt-0.5 text-[16px] font-semibold text-ink">
              {pricedPulls ? money.format(pullValue) : "Unpriced"}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--canvas-deep)] px-3 py-2">
            <p className="text-[10px] uppercase tracking-[0.12em] text-ink-muted">Cost</p>
            <p className="mt-0.5 text-[16px] font-semibold text-ink">
              {session.purchase_cost != null ? money.format(session.purchase_cost) : "—"}
            </p>
          </div>
        </div>

        {session.status === "completed" ? (
          <p className="mt-4 text-[11.5px] leading-relaxed text-ink-muted">
            Completed. The sealed quantity left active inventory and {pulls.length} card records were added.
            Reversing restores the sealed item and archives the cards instead of deleting them.
          </p>
        ) : null}
      </GlassSurface>

      <div className="mt-5 flex items-center justify-between">
        <h2 className="text-[15px] font-semibold text-ink">Cards pulled</h2>
        {isActive ? (
          <GlassButton size="sm" variant="glass" onClick={() => setPickerOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Add a card
          </GlassButton>
        ) : null}
      </div>

      {pulls.length ? (
        <ul className="mt-3 divide-y divide-[var(--line)]">
          {pulls.map((pull) => (
            <li key={pull.id} className="flex items-center gap-3 py-2.5">
              <CardArt src={pull.image_url} alt={pull.card_title} className="w-9 shrink-0" rounded="rounded-md" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-semibold text-ink">{pull.card_title}</p>
                <p className="truncate text-[11px] text-ink-muted">
                  {pull.set_name} · {pull.card_number} {pull.rarity ? `· ${pull.rarity}` : ""}
                </p>
              </div>
              <p className="shrink-0 text-[11.5px] text-ink-soft">
                {pull.market_value != null ? money.format(pull.market_value) : "Unpriced"}
              </p>
              {isActive ? (
                <button
                  type="button"
                  onClick={() => removePull(pull.id)}
                  aria-label="Remove pull"
                  className="focus-ring rounded-full p-1.5 text-ink-muted hover:text-negative"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 rounded-2xl border border-dashed border-[var(--line-strong)] px-4 py-8 text-center text-[12px] text-ink-soft">
          No cards recorded yet. Only add cards you have actually pulled.
        </p>
      )}

      {isActive ? (
        <div className="mt-6 space-y-2">
          <GlassButton className="w-full" onClick={runComplete} disabled={busy || !pulls.length}>
            {busy === "complete" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            Complete session
          </GlassButton>
          <p className="text-[10.5px] leading-relaxed text-ink-muted">
            Completing removes the opened quantity from your sealed inventory and adds each pulled card as
            its own item. Nothing is invented: only the cards listed above are added.
          </p>
        </div>
      ) : session.status === "completed" ? (
        <GlassButton variant="outline" className="mt-6 w-full" onClick={() => setConfirmReverse(true)} disabled={busy}>
          <RotateCcw className="h-4 w-4" /> Reverse this session
        </GlassButton>
      ) : (
        <p className="mt-6 text-[12px] text-ink-soft">This session was reversed.</p>
      )}

      <CandidatePicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        title="Add a pulled card"
        onPick={addPull}
      />

      <GlassModal
        open={confirmReverse}
        onOpenChange={setConfirmReverse}
        title="Reverse this opening?"
        description="The sealed product returns to active inventory and the cards added by this session are archived. Nothing is deleted."
        footer={
          <>
            <GlassButton variant="outline" onClick={() => setConfirmReverse(false)}>
              Cancel
            </GlassButton>
            <GlassButton variant="danger" onClick={runReverse} disabled={busy === "reverse"}>
              {busy === "reverse" ? "Reversing…" : "Reverse"}
            </GlassButton>
          </>
        }
      />
    </div>
  );
}