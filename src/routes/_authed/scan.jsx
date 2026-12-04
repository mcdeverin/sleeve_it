import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  Camera,
  Check,
  ImagePlus,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import GlassSurface from "@/components/glass/GlassSurface";
import GlassButton from "@/components/glass/GlassButton";
import GlassToolbar from "@/components/glass/GlassToolbar";
import EmptyState from "@/components/common/EmptyState";
import ScanReviewCard from "@/components/scan/ScanReviewCard";
import CandidatePicker from "@/components/scan/CandidatePicker";
import ItemFormSheet from "@/components/collection/ItemFormSheet";
import { notify } from "@/components/glass/GlassToast";
import { recognizeScan } from "@/lib/server-fns";
import { cardToInventory } from "@/lib/catalog-client";
import { base44 } from "@/api/base44Client";
import { APP } from "@/config/app";

export const Route = createFileRoute("/_authed/scan")({
  validateSearch: (search) => ({
    session: typeof search.session === "string" ? search.session : undefined,
  }),
  component: ScanPage,
});

const newKey = () =>
  typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Math.random());

function ScanPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { session: resumeId } = Route.useSearch();
  const recognize = useServerFn(recognizeScan);

  const cameraRef = useRef(null);
  const galleryRef = useRef(null);

  const [phase, setPhase] = useState("capture");
  const [files, setFiles] = useState([]);
  const [detections, setDetections] = useState([]);
  const [session, setSession] = useState(null);
  const [busy, setBusy] = useState(null);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState(null);
  const [failures, setFailures] = useState([]);
  const [pickerFor, setPickerFor] = useState(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [ownedIndex, setOwnedIndex] = useState({});

  const loadOwned = useCallback(async () => {
    try {
      const page = await base44.entities.InventoryItem.filter(
        { status: { $ne: "archived" } },
        { limit: 500 }
      );
      const index = {};
      (page.items || []).forEach((item) => {
        if (!item.catalog_id) return;
        index[item.catalog_id] = (index[item.catalog_id] || 0) + (item.quantity || 1);
      });
      setOwnedIndex(index);
    } catch {
      setOwnedIndex({});
    }
  }, []);

  useEffect(() => {
    loadOwned();
  }, [loadOwned]);

  useEffect(() => {
    if (!resumeId) return;
    let cancelled = false;
    (async () => {
      setBusy("resume");
      setProgress("Reopening your unfinished scan…");
      try {
        const record = await base44.entities.ScanSession.get(resumeId);
        const page = await base44.entities.ScanDetection.filter(
          { scan_session_id: resumeId },
          { limit: 60 }
        );
        if (cancelled) return;
        setSession(record);
        setDetections(
          (page.items || []).map((item) => ({
            key: item.id,
            dbId: item.id,
            image_uri: item.image_uri,
            kind: item.object_type,
            extracted: item.extracted || {},
            card: item.extracted?.matched_card || null,
            candidates: [],
            quality: item.confidence || "needs_review",
            quantity: item.quantity || 1,
            condition: "not_assessed",
            finish: "",
            notes: "",
            preview: null,
          }))
        );
        setPhase("review");
      } catch (err) {
        if (!cancelled) setError(err?.message || "That scan session could not be reopened");
      } finally {
        if (!cancelled) setBusy(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [resumeId]);

  const addFiles = (list) => {
    const incoming = Array.from(list || []).filter((file) => file.type.startsWith("image/"));
    if (!incoming.length) return;
    setFiles((prev) =>
      [...prev, ...incoming.map((file) => ({ file, preview: URL.createObjectURL(file), key: newKey() }))].slice(0, 6)
    );
    setError(null);
  };

  const startScan = async () => {
    if (!files.length) return;
    setError(null);
    setFailures([]);
    setBusy("uploading");
    try {
      setProgress("Uploading photographs privately…");
      const uris = [];
      const previewByUri = {};
      for (const entry of files) {
        const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file: entry.file });
        uris.push(file_uri);
        previewByUri[file_uri] = entry.preview;
      }

      setProgress("Reading the objects in your photographs…");
      setBusy("recognizing");
      const created = await base44.entities.ScanSession.create({
        capture_type: files.length > 1 ? "batch" : "camera",
        status: "review",
        image_count: uris.length,
      });
      setSession(created);

      const result = await recognize({ data: { fileUris: uris } });

      const mapped = (result.detections || []).map((detection) => ({
        key: newKey(),
        image_uri: detection.image_uri,
        kind: detection.kind,
        extracted: detection.extracted,
        card: detection.match,
        candidates: detection.candidates || [],
        quality: detection.quality,
        quantity: 1,
        condition: "not_assessed",
        finish: "",
        notes: "",
        preview: previewByUri[detection.image_uri] || null,
      }));

      setDetections(mapped);
      setFailures(result.failures || []);

      if (mapped.length) {
        const saved = await base44.entities.ScanDetection.bulkCreate(
          mapped.map((detection) => ({
            scan_session_id: created.id,
            image_uri: detection.image_uri,
            object_type: detection.kind,
            extracted: { ...detection.extracted, matched_card: detection.card || null },
            candidate_ids: (detection.candidates || []).map((card) => card.id),
            confirmed_catalog_id: detection.card?.id || null,
            confirmed_title: detection.card?.name || detection.extracted?.product_name || null,
            confidence: detection.quality,
            review_status: "pending",
            quantity: 1,
          }))
        );
        const rows = Array.isArray(saved) ? saved : saved?.items || [];
        setDetections((prev) =>
          prev.map((detection, index) => ({ ...detection, dbId: rows[index]?.id || null }))
        );
        await base44.entities.ScanSession.update(created.id, {
          detection_count: mapped.length,
        });
      }

      setPhase("review");
    } catch (err) {
      setError(err?.message || "Recognition failed. Your photographs are still here.");
    } finally {
      setBusy(null);
      setProgress("");
    }
  };

  const patchDetection = (key, patch) =>
    setDetections((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  const removeDetection = (key) => setDetections((prev) => prev.filter((item) => item.key !== key));

  const buildItem = (detection) => {
    if (detection.card) {
      return cardToInventory(detection.card, {
        quantity: detection.quantity || 1,
        condition: detection.condition,
        finish: detection.finish || null,
        notes: detection.notes || null,
        scan_session_id: session?.id || null,
        photo_uri: detection.image_uri || null,
      });
    }
    const isSealed = detection.kind === "sealed_product";
    return {
      object_type: isSealed ? "sealed_product" : "custom",
      title:
        detection.extracted?.product_name ||
        detection.extracted?.card_name ||
        "Unidentified item",
      quantity: detection.quantity || 1,
      condition: detection.condition,
      finish: detection.finish || null,
      notes: detection.notes || null,
      status: "owned",
      verification: "unverified",
      confidence: detection.quality === "unidentified" ? "unidentified" : "needs_review",
      photo_uri: detection.image_uri || null,
      purchase_currency: APP.currency,
      scan_session_id: session?.id || null,
      custom_fields: {
        product_type: detection.extracted?.product_type || null,
        barcode: detection.extracted?.barcode || null,
        visible_text: detection.extracted?.visible_text || null,
        grading_company: detection.extracted?.grading_company || null,
        grade: detection.extracted?.grade || null,
      },
    };
  };

  const confirmAll = async () => {
    if (!detections.length) return;
    setSaving(true);
    try {
      const created = await base44.entities.InventoryItem.bulkCreate(detections.map(buildItem));
      const rows = Array.isArray(created) ? created : created?.items || [];

      await base44.entities.ScanDetection.bulkUpdate(
        detections
          .filter((detection) => detection.dbId)
          .map((detection) => ({
            id: detection.dbId,
            review_status: detection.card ? "confirmed" : "saved_custom",
            confirmed_catalog_id: detection.card?.id || null,
            confirmed_title: detection.card?.name || detection.extracted?.product_name || null,
            confidence: detection.card ? "matched" : detection.quality,
            inventory_item_id: rows[detections.indexOf(detection)]?.id || null,
          }))
      );

      if (session?.id) {
        await base44.entities.ScanSession.update(session.id, {
          status: "saved",
          saved_count: rows.length,
          completed_date: new Date().toISOString(),
        });
      }

      await queryClient.invalidateQueries({ queryKey: ["inventory"] });
      notify.saved(`${rows.length} ${rows.length === 1 ? "item" : "items"} saved to your collection`);
      navigate({ to: "/collection" });
    } catch (err) {
      notify.error(err?.message || "Could not save these items");
    } finally {
      setSaving(false);
    }
  };

  const saveForLater = async () => {
    if (session?.id) {
      await base44.entities.ScanSession.update(session.id, {
        status: "paused",
        detection_count: detections.length,
      });
    }
    notify.info("Saved for later. Reopen it from your home screen.");
    navigate({ to: "/" });
  };

  const reset = () => {
    setPhase("capture");
    setFiles([]);
    setDetections([]);
    setSession(null);
    setError(null);
    setFailures([]);
    navigate({ to: "/scan", search: {} });
  };

  const addManualItem = async (payload) => {
    const created = await base44.entities.InventoryItem.create({
      ...payload,
      object_type: payload.object_type || "custom",
      status: "owned",
      verification: "unverified",
      confidence: "unidentified",
      purchase_currency: APP.currency,
      scan_session_id: session?.id || null,
    });
    await queryClient.invalidateQueries({ queryKey: ["inventory"] });
    if (session?.id) {
      await base44.entities.ScanDetection.create({
        scan_session_id: session.id,
        object_type: payload.object_type || "custom",
        extracted: { card_name: payload.title },
        confidence: "unidentified",
        review_status: "saved_custom",
        quantity: payload.quantity || 1,
        inventory_item_id: created.id,
      });
    }
    notify.saved("Item added");
  };

  const picker = detections.find((detection) => detection.key === pickerFor) || null;

  return (
    <div className="animate-fade-up">
      <GlassToolbar
        eyebrow="Scanner"
        title="Scan anything"
        subtitle="One photograph can hold cards, slabs and sealed products. Nothing is added to your collection until you confirm it."
      />

      {phase === "capture" ? (
        <>
          <GlassSurface className="p-6">
            <div className="flex flex-col items-center rounded-[22px] border border-dashed border-[var(--line-strong)] px-5 py-10 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand/15 text-brand-deep dark:text-brand">
                <Camera className="h-6 w-6" strokeWidth={1.6} />
              </span>
              <h2 className="mt-4 text-[15px] font-semibold text-ink">Frame the objects</h2>
              <p className="mt-1.5 max-w-xs text-[12.5px] leading-relaxed text-ink-soft">
                Lay cards flat, keep labels and barcodes facing the camera, and avoid glare. Photograph a
                whole binder page at once if you like.
              </p>
              <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                <GlassButton onClick={() => cameraRef.current?.click()}>
                  <Camera className="h-4 w-4" /> Take a photo
                </GlassButton>
                <GlassButton variant="glass" onClick={() => galleryRef.current?.click()}>
                  <ImagePlus className="h-4 w-4" /> Choose photos
                </GlassButton>
              </div>
              <p className="mt-3 text-[10.5px] text-ink-muted">
                Camera access is granted by your browser. Uploads are stored privately.
              </p>
            </div>

            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              multiple
              className="hidden"
              onChange={(event) => {
                addFiles(event.target.files);
                event.target.value = "";
              }}
            />
            <input
              ref={galleryRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(event) => {
                addFiles(event.target.files);
                event.target.value = "";
              }}
            />

            {files.length ? (
              <div className="mt-5">
                <div className="flex items-center justify-between">
                  <p className="eyebrow">{files.length} photograph{files.length === 1 ? "" : "s"} ready</p>
                  <button
                    type="button"
                    onClick={() => setFiles([])}
                    className="focus-ring text-[11.5px] font-semibold text-ink-muted hover:text-ink"
                  >
                    Clear
                  </button>
                </div>
                <div className="mt-2 flex gap-2 overflow-x-auto no-scrollbar">
                  {files.map((entry) => (
                    <div key={entry.key} className="relative shrink-0">
                      <img
                        src={entry.preview}
                        alt=""
                        className="h-24 w-24 rounded-xl object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setFiles((prev) => prev.filter((item) => item.key !== entry.key))}
                        className="focus-ring absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-brand-deep text-white"
                        aria-label="Remove photograph"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
                <GlassButton className="mt-4 w-full" onClick={startScan} disabled={Boolean(busy)}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  {busy ? progress || "Working…" : "Identify these objects"}
                </GlassButton>
              </div>
            ) : null}

            {error ? (
              <div className="mt-4 rounded-2xl bg-negative/10 px-3 py-2.5 text-[12px] leading-relaxed text-negative">
                {error}
                <button
                  type="button"
                  onClick={startScan}
                  className="ml-2 font-semibold underline underline-offset-2"
                >
                  Retry
                </button>
              </div>
            ) : null}
          </GlassSurface>

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <GlassButton variant="glass" onClick={() => setManualOpen(true)}>
              <Plus className="h-4 w-4" /> Add an item manually
            </GlassButton>
            <GlassButton as="a" href="/collection" variant="ghost">
              Go to collection
            </GlassButton>
          </div>

          <p className="mt-5 text-[11px] leading-relaxed text-ink-muted">
            Recognition reads printed text and matches it against the catalogue. It cannot see inside a
            sealed product, and it will never invent a card it cannot read.
          </p>
        </>
      ) : (
        <>
          <div className="mb-4 flex items-center justify-between">
            <p className="text-[12.5px] text-ink-soft">
              {detections.length
                ? `${detections.length} object${detections.length === 1 ? "" : "s"} detected`
                : "No objects detected"}
            </p>
            <button
              type="button"
              onClick={reset}
              className="focus-ring inline-flex items-center gap-1.5 rounded-full text-[11.5px] font-semibold text-ink-muted hover:text-ink"
            >
              <RotateCcw className="h-3.5 w-3.5" /> New scan
            </button>
          </div>

          {failures.length ? (
            <div className="mb-3 rounded-2xl bg-warning/10 px-3 py-2.5 text-[11.5px] leading-relaxed text-warning">
              {failures.length} photograph{failures.length === 1 ? "" : "s"} could not be read. Try a
              closer, brighter shot of only those objects.
            </div>
          ) : null}

          {detections.length ? (
            <div className="space-y-2.5">
              {detections.map((detection) => {
                const ownedCount = detection.card ? ownedIndex[detection.card.id] : 0;
                return (
                  <div key={detection.key}>
                    <ScanReviewCard
                      detection={detection}
                      onChange={(patch) => patchDetection(detection.key, patch)}
                      onRemove={() => removeDetection(detection.key)}
                      onSearch={() => setPickerFor(detection.key)}
                    />
                    {ownedCount ? (
                      <p className="mt-1 pl-1 text-[11px] text-ink-muted">
                        Collection match: you already own {ownedCount} {ownedCount === 1 ? "copy" : "copies"} of
                        this print. Saving adds a new physical copy.
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={AlertTriangle}
              artwork="scanner"
              title="Nothing identifiable in this photograph"
              description="Try again with better light, less glare, or one object per frame. You can also add the item manually."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <GlassButton onClick={reset}>Try another photo</GlassButton>
                  <GlassButton variant="glass" onClick={() => setManualOpen(true)}>
                    Add manually
                  </GlassButton>
                </div>
              }
            />
          )}

          <div className="mt-5 space-y-2">
            <GlassButton
              className={`w-full ${saving ? "sleeve-shimmer relative overflow-hidden" : ""}`}
              onClick={confirmAll}
              disabled={saving || !detections.length}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              {saving
                ? "Saving…"
                : `Confirm ${detections.reduce((sum, item) => sum + (item.quantity || 1), 0)} item${
                    detections.reduce((sum, item) => sum + (item.quantity || 1), 0) === 1 ? "" : "s"
                  }`}
            </GlassButton>
            <div className="flex gap-2">
              <GlassButton variant="glass" className="flex-1" onClick={() => setManualOpen(true)}>
                <Plus className="h-4 w-4" /> Add a missed item
              </GlassButton>
              <GlassButton variant="outline" className="flex-1" onClick={saveForLater}>
                <Save className="h-4 w-4" /> Save for later
              </GlassButton>
            </div>
          </div>
        </>
      )}

      <CandidatePicker
        open={Boolean(pickerFor)}
        onOpenChange={(open) => setPickerFor(open ? pickerFor : null)}
        initialTerm={picker?.extracted?.card_name || ""}
        title="Choose the correct print"
        onPick={(card) =>
          patchDetection(pickerFor, { card, quality: "matched", candidates: [card] })
        }
      />

      <ItemFormSheet open={manualOpen} onOpenChange={setManualOpen} onSave={addManualItem} title="Add a missed item" />
    </div>
  );
}