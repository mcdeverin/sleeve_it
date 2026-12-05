import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Camera, Check, ImagePlus, Loader2, Plus, RotateCcw, Save, Search, Trash2 } from "lucide-react";
import GlassSurface from "@/components/glass/GlassSurface";
import GlassButton from "@/components/glass/GlassButton";
import GlassToolbar from "@/components/glass/GlassToolbar";
import EmptyState from "@/components/common/EmptyState";
import ScanReviewCard from "@/components/scan/ScanReviewCard";
import ScanSummary from "@/components/scan/ScanSummary";
import CandidatePicker from "@/components/scan/CandidatePicker";
import ItemFormSheet from "@/components/collection/ItemFormSheet";
import { notify } from "@/components/glass/GlassToast";
import { recognizeScan } from "@/lib/server-fns";
import { cardToInventory } from "@/lib/catalog-client";
import { base44 } from "@/api/base44Client";
import { APP } from "@/config/app";
import { useAuth } from "@/lib/AuthContext";
import { useUserProfile } from "@/hooks/useInventory";
import { useCollectionInsights } from "@/hooks/useCollectionInsights";
import { analyzeScan } from "@/lib/scan-insights";
import {
  MAX_SCAN_PHOTOS,
  SCAN_MODES,
  intentFromMode,
  isSaveable,
  modeFromIntent,
  needsConfirmation,
} from "@/lib/scan-rules";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/scan")({
  validateSearch: (search) => ({
    session: typeof search.session === "string" ? search.session : undefined,
    mode: search.mode === "lookup" || search.mode === "add" ? search.mode : undefined,
  }),
  component: ScanPage,
});

const MODE_KEY = "sleeve-it:scan-mode";
const ENGLISH = /^(en|eng|english)$/i;
const asArray = (value) => (Array.isArray(value) ? value : value?.items || []);
const qty = (value) => Math.max(1, Number(value) || 1);
const newKey = () =>
  typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Math.random());

function rememberedMode() {
  try {
    const value = window.localStorage.getItem(MODE_KEY);
    return value === "lookup" || value === "add" ? value : null;
  } catch {
    return null;
  }
}

/* ----------------------------- detection state ---------------------------- */

const REVIEW_FIELDS = [
  "confirmed",
  "quantity",
  "condition",
  "finish",
  "language",
  "edition",
  "grading_company",
  "grade",
  "cert_number",
  "title",
  "notes",
];

function fromRecognition(raw, preview = null) {
  const x = raw.extracted || {};
  return {
    key: newKey(),
    dbId: null,
    image_uri: raw.image_uri || null,
    kind: raw.kind || "unknown",
    extracted: x,
    card: raw.match || null,
    candidates: raw.candidates || [],
    quality: raw.quality || "needs_review",
    reason: raw.review_reason || null,
    confirmed: false,
    quantity: 1,
    condition: "not_assessed",
    finish: x.finish || "",
    language: x.language && !ENGLISH.test(x.language) ? x.language : "",
    edition: x.first_edition ? "1st Edition" : "",
    grading_company: x.grading_company || "",
    grade: x.grade || "",
    cert_number: x.cert_number || "",
    title: raw.match ? "" : x.card_name || x.product_name || "",
    notes: "",
    saveAs: "owned",
    askingUsd: null,
    savedItemId: null,
    savedStatus: null,
    preview,
  };
}

function fromRecord(record) {
  const state = record.review_state || {};
  const base = fromRecognition({
    image_uri: record.image_uri,
    kind: record.object_type,
    extracted: record.extracted || {},
    match: record.extracted?.matched_card || null,
    quality: record.confidence || "needs_review",
    review_reason: state.reason || null,
  });
  const restored = {};
  for (const field of REVIEW_FIELDS) if (state[field] !== undefined && state[field] !== null) restored[field] = state[field];
  return {
    ...base,
    ...restored,
    key: record.id,
    dbId: record.id,
    saveAs: state.save_as === "wishlist" ? "wishlist" : "owned",
    askingUsd: state.asking_usd ?? null,
  };
}

function reviewState(detection) {
  const state = { reason: detection.reason, save_as: detection.saveAs, asking_usd: detection.askingUsd };
  for (const field of REVIEW_FIELDS) state[field] = detection[field] ?? null;
  return state;
}

// Every review edit, so a paused scan resumes exactly as it was left.
function persistable(detection) {
  return {
    object_type: detection.kind,
    extracted: { ...detection.extracted, matched_card: detection.card || null },
    confirmed_catalog_id: detection.card?.id || null,
    confirmed_title: detection.card?.name || detection.title || null,
    confidence: detection.quality,
    quantity: qty(detection.quantity),
    review_state: reviewState(detection),
  };
}

function detectionRecord(detection, sessionId) {
  return {
    scan_session_id: sessionId,
    image_uri: detection.image_uri,
    candidate_ids: (detection.candidates || []).map((card) => card.id),
    review_status: "pending",
    ...persistable(detection),
  };
}

function buildItem(detection, status, sessionId) {
  const graded = detection.kind === "graded_card";
  const common = {
    quantity: qty(detection.quantity),
    condition: graded ? "not_assessed" : detection.condition,
    finish: detection.finish || null,
    language: detection.language || null,
    edition: detection.edition || null,
    notes: detection.notes || null,
    status,
    photo_uri: detection.image_uri || null,
    scan_session_id: sessionId || null,
  };
  const gradeFields = graded
    ? {
        object_type: "graded_card",
        grading_company: detection.grading_company || null,
        grade: detection.grade || null,
        cert_number: detection.cert_number || null,
        // The catalogue price is for a raw card; it is not a slab's value.
        market_value: null,
        market_value_source: null,
        market_value_updated: null,
      }
    : {};
  if (detection.card) return cardToInventory(detection.card, { ...common, ...gradeFields });

  return {
    object_type: detection.kind === "sealed_product" ? "sealed_product" : graded ? "graded_card" : "custom",
    title: String(detection.title || "").trim(),
    ...common,
    ...gradeFields,
    verification: "unverified",
    confidence: detection.quality === "unidentified" ? "unidentified" : "needs_review",
    purchase_currency: APP.currency,
    custom_fields: {
      product_type: detection.extracted?.product_type || null,
      barcode: detection.extracted?.barcode || null,
      visible_text: detection.extracted?.visible_text || null,
    },
  };
}

/* ---------------------------------- page --------------------------------- */

function ModeSwitch({ mode, onChange }) {
  const active = SCAN_MODES.find((entry) => entry.value === mode) || SCAN_MODES[0];
  return (
    <div className="mb-4">
      <div role="radiogroup" aria-label="Scan mode" className="grid grid-cols-2 rounded-full bg-[var(--track)] p-1">
        {SCAN_MODES.map((entry) => (
          <button
            key={entry.value}
            type="button"
            role="radio"
            aria-checked={mode === entry.value}
            onClick={() => onChange(entry.value)}
            className={cn(
              "focus-ring min-h-[40px] rounded-full px-3 text-[13px] font-semibold transition-colors",
              mode === entry.value ? "bg-[var(--canvas)] text-ink shadow-sm" : "text-ink-soft hover:text-ink"
            )}
          >
            {entry.label}
          </button>
        ))}
      </div>
      <p className="mt-1.5 px-1 text-[11.5px] text-ink-muted">{active.hint}</p>
    </div>
  );
}

function ScanPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { data: profile } = useUserProfile(true);
  const { session: resumeId, mode: modeParam } = Route.useSearch();
  const recognize = useServerFn(recognizeScan);

  const cameraRef = useRef(null);
  const galleryRef = useRef(null);
  const savingRef = useRef(false);
  const savingKeys = useRef(new Set());
  // Refs, not state, so overlapping calls see the session and row ids at once.
  const sessionRef = useRef(null);
  const dbIdRef = useRef(new Map());
  const ensureQueue = useRef(Promise.resolve());

  const [mode, setModeState] = useState(() => modeParam || rememberedMode() || "lookup");
  const [phase, setPhase] = useState("capture");
  const [files, setFiles] = useState([]);
  const [detections, setDetections] = useState([]);
  const [session, setSession] = useState(null);
  const [removedDbIds, setRemovedDbIds] = useState([]);
  const [busy, setBusy] = useState(null);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState(null);
  const [failures, setFailures] = useState([]);
  const [pickerFor, setPickerFor] = useState(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pausing, setPausing] = useState(false);
  const [savingNow, setSavingNow] = useState({});
  const [busyCopyId, setBusyCopyId] = useState(null);

  // The profile's saved preference applies when this device has none.
  useEffect(() => {
    if (modeParam || rememberedMode() || !profile?.scanner_intent) return;
    setModeState(modeFromIntent(profile.scanner_intent));
  }, [profile?.scanner_intent, modeParam]);

  const setMode = (next) => {
    setModeState(next);
    try {
      window.localStorage.setItem(MODE_KEY, next);
    } catch {
      // Private browsing: the choice lasts for this visit.
    }
    if (profile?.id && profile.scanner_intent !== intentFromMode(next)) {
      base44.entities.UserProfile.update(profile.id, { scanner_intent: intentFromMode(next) }).catch(() => {});
    }
  };

  /* ------------------------------- resume -------------------------------- */

  useEffect(() => {
    if (!resumeId || !user?.id) return;
    let cancelled = false;
    (async () => {
      setBusy("resume");
      setProgress("Reopening your unfinished scan…");
      try {
        const record = await base44.entities.ScanSession.get(resumeId);
        if (!record || record.created_by_id !== user.id) throw new Error("That scan could not be found");
        if (record.status === "saved") throw new Error("That scan was already saved to your collection");
        const page = await base44.entities.ScanDetection.filter(
          { scan_session_id: resumeId, created_by_id: user.id, review_status: "pending" },
          { limit: 200 }
        );
        if (cancelled) return;
        sessionRef.current = record;
        setSession(record);
        setDetections(asArray(page).map(fromRecord));
        setModeState("add");
        setPhase("review");
      } catch (err) {
        if (!cancelled) setError(err?.message || "That scan session could not be reopened");
      } finally {
        if (!cancelled) {
          setBusy(null);
          setProgress("");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [resumeId, user?.id]);

  /* ------------------------------- capture ------------------------------- */

  const addFiles = (list) => {
    const incoming = Array.from(list || []).filter((file) => file.type.startsWith("image/"));
    if (!incoming.length) return;
    setFiles((prev) => {
      const next = [...prev, ...incoming.map((file) => ({ file, preview: URL.createObjectURL(file), key: newKey() }))];
      if (next.length > MAX_SCAN_PHOTOS) {
        notify.info(`Up to ${MAX_SCAN_PHOTOS} photos per scan. The first ${MAX_SCAN_PHOTOS} were kept.`);
      }
      return next.slice(0, MAX_SCAN_PHOTOS);
    });
    setError(null);
  };

  // Creates the scan session and its detection rows the first time they are
  // needed. Look up mode never calls this unless the collector saves for later.
  // Calls run one after another, so a save tapped while the session is still
  // being created cannot create a second one.
  const ensureSession = (list = detections, imageCount = files.length) => {
    const run = ensureQueue.current.then(async () => {
      let current = sessionRef.current;
      if (!current) {
        current = await base44.entities.ScanSession.create({
          capture_type: imageCount > 1 ? "batch" : "camera",
          status: "review",
          image_count: imageCount || 0,
          detection_count: list.length,
        });
        sessionRef.current = current;
        setSession(current);
      }
      let withIds = list.map((detection) =>
        detection.dbId || !dbIdRef.current.has(detection.key)
          ? detection
          : { ...detection, dbId: dbIdRef.current.get(detection.key) }
      );
      const missing = withIds.filter((detection) => !detection.dbId);
      if (missing.length) {
        const rows = asArray(
          await base44.entities.ScanDetection.bulkCreate(missing.map((detection) => detectionRecord(detection, current.id)))
        );
        missing.forEach((detection, index) => {
          if (rows[index]?.id) dbIdRef.current.set(detection.key, rows[index].id);
        });
        withIds = withIds.map((detection) =>
          dbIdRef.current.has(detection.key) ? { ...detection, dbId: dbIdRef.current.get(detection.key) } : detection
        );
        setDetections((prev) =>
          prev.map((detection) =>
            dbIdRef.current.has(detection.key) ? { ...detection, dbId: dbIdRef.current.get(detection.key) } : detection
          )
        );
      }
      return { session: current, list: withIds };
    });
    ensureQueue.current = run.catch(() => {});
    return run;
  };

  const startScan = async () => {
    if (!files.length || busy) return;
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

      setProgress(mode === "lookup" ? "Looking it up…" : "Reading the objects in your photographs…");
      setBusy("recognizing");
      const result = await recognize({ data: { fileUris: uris } });
      const mapped = (result.detections || []).map((raw) => fromRecognition(raw, previewByUri[raw.image_uri] || null));

      sessionRef.current = null;
      dbIdRef.current = new Map();
      setSession(null);
      setRemovedDbIds([]);
      setDetections(mapped);
      setFailures(result.failures || []);
      setPhase("review");

      // Add mode keeps the scan as an unfinished session straight away, as before.
      if (mode === "add" && mapped.length) {
        ensureSession(mapped, uris.length).catch(() => {
          notify.info("This scan could not be kept as unfinished. Save it before leaving.");
        });
      }
    } catch (err) {
      setError(err?.message || "Recognition failed. Your photographs are still here.");
    } finally {
      setBusy(null);
      setProgress("");
    }
  };

  /* ------------------------------- review -------------------------------- */

  const patchDetection = (key, patch) =>
    setDetections((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  const removeDetection = (key) => {
    const target = detections.find((item) => item.key === key);
    if (target?.dbId) setRemovedDbIds((prev) => [...prev, target.dbId]);
    setDetections((prev) => prev.filter((item) => item.key !== key));
  };

  const matchedCards = useMemo(
    () => detections.filter((detection) => detection.card && detection.kind !== "receipt").map((detection) => detection.card),
    [detections]
  );
  const insights = useCollectionInsights(matchedCards);
  const analysis = useMemo(() => analyzeScan(insights.data, detections, mode), [insights.data, detections, mode]);

  const insightStateFor = (detection) => {
    if (!detection.card) return null;
    if (analysis.byKey[detection.key]) return "ready";
    if (insights.isError) return "error";
    if (insights.isFetching || insights.isLoading) return "loading";
    return "ready";
  };

  const pendingSave = detections.filter((detection) => detection.kind !== "receipt" && !detection.savedItemId);
  const blockers = pendingSave.filter((detection) => needsConfirmation(detection) || !isSaveable(detection)).length;
  const totalQty = pendingSave.reduce((sum, detection) => sum + qty(detection.quantity), 0);

  // Look up mode: one explicit save, never a batch.
  const saveNow = async (detection, status) => {
    if (savingKeys.current.has(detection.key) || detection.savedItemId) return;
    if (needsConfirmation(detection) || !isSaveable(detection)) return;
    savingKeys.current.add(detection.key);
    setSavingNow((prev) => ({ ...prev, [detection.key]: status }));
    try {
      const item = await base44.entities.InventoryItem.create(buildItem(detection, status, null));
      patchDetection(detection.key, { savedItemId: item.id, savedStatus: status });
      await queryClient.invalidateQueries({ queryKey: ["inventory"] });
      notify.saved(status === "wishlist" ? "Added to your wishlist" : "Added to your collection");
    } catch (err) {
      notify.error(err?.message || "Could not save this item");
    } finally {
      savingKeys.current.delete(detection.key);
      setSavingNow((prev) => {
        const next = { ...prev };
        delete next[detection.key];
        return next;
      });
    }
  };

  // Changes one owned copy's trade status, only when the collector asks.
  const markCopy = async (copyId, status) => {
    setBusyCopyId(copyId);
    try {
      const item = await base44.entities.InventoryItem.get(copyId);
      if (!item || item.created_by_id !== user?.id) throw new Error("That copy is not in your collection");
      if (!["owned", "for_trade"].includes(item.status)) throw new Error("That copy changed. Reload to see it.");
      await base44.entities.InventoryItem.update(copyId, { status });
      await base44.entities.InventoryEvent.create({
        inventory_item_id: copyId,
        event_type: "status_changed",
        from_status: item.status,
        to_status: status,
        note: "Changed from the scanner",
      }).catch(() => {});
      await queryClient.invalidateQueries({ queryKey: ["inventory"] });
      notify.saved(status === "for_trade" ? "Marked for trade" : "Kept in your collection");
    } catch (err) {
      notify.error(err?.message || "Could not update that copy");
    } finally {
      setBusyCopyId(null);
    }
  };

  // Add mode: save every confirmed item once. The session is claimed with a
  // conditional update, and rows linked by an earlier attempt are skipped, so a
  // double tap, a second tab or a retry cannot add the same items twice.
  const confirmAll = async () => {
    if (savingRef.current || !pendingSave.length) return;
    if (blockers) {
      notify.error(`Confirm or correct ${blockers} uncertain ${blockers === 1 ? "item" : "items"} first`);
      return;
    }
    savingRef.current = true;
    setSaving(true);
    let claimedFrom = null;
    let sessionId = null;
    let createdIds = [];
    try {
      const { session: current, list } = await ensureSession();
      sessionId = current.id;
      const fresh = await base44.entities.ScanSession.get(current.id);
      if (!fresh || fresh.created_by_id !== user?.id) throw new Error("This scan could not be found");
      if (fresh.status === "saved") throw new Error("This scan was already saved to your collection");
      if (fresh.status === "saving") throw new Error("This scan is already being saved");
      const claim = await base44.entities.ScanSession.updateMany(
        { id: current.id, status: fresh.status },
        { $set: { status: "saving" } }
      );
      if (claim?.updated !== 1) throw new Error("This scan is already being saved");
      claimedFrom = fresh.status;

      const records = asArray(
        await base44.entities.ScanDetection.filter(
          { scan_session_id: current.id, created_by_id: user.id },
          { limit: 500 }
        )
      );
      const linked = new Set(records.filter((row) => row.inventory_item_id).map((row) => row.id));
      const todo = list.filter(
        (detection) => detection.kind !== "receipt" && !detection.savedItemId && !(detection.dbId && linked.has(detection.dbId))
      );

      const created = todo.length
        ? asArray(
            await base44.entities.InventoryItem.bulkCreate(
              todo.map((detection) => buildItem(detection, detection.saveAs === "wishlist" ? "wishlist" : "owned", current.id))
            )
          )
        : [];
      createdIds = created.map((row) => row.id).filter(Boolean);
      if (createdIds.length !== todo.length) throw new Error("Not every item could be saved. Nothing was added.");

      const updates = [
        ...todo
          .map((detection, index) =>
            detection.dbId
              ? {
                  id: detection.dbId,
                  ...persistable(detection),
                  review_status: detection.card ? "confirmed" : "saved_custom",
                  inventory_item_id: created[index].id,
                }
              : null
          )
          .filter(Boolean),
        ...list
          .filter((detection) => detection.kind === "receipt" && detection.dbId)
          .map((detection) => ({ id: detection.dbId, review_status: "dismissed" })),
        ...removedDbIds.map((id) => ({ id, review_status: "dismissed" })),
      ];
      if (updates.length) await base44.entities.ScanDetection.bulkUpdate(updates);

      await base44.entities.ScanSession.update(current.id, {
        status: "saved",
        saved_count: createdIds.length,
        completed_date: new Date().toISOString(),
      });
      claimedFrom = null;
      const savedCount = createdIds.length;
      createdIds = [];

      await queryClient.invalidateQueries({ queryKey: ["inventory"] });
      await queryClient.invalidateQueries({ queryKey: ["scan-sessions"] });
      notify.saved(`${savedCount} ${savedCount === 1 ? "item" : "items"} saved`);
      navigate({ to: "/collection" });
    } catch (err) {
      if (createdIds.length) {
        await Promise.all(createdIds.map((id) => base44.entities.InventoryItem.delete(id).catch(() => {})));
      }
      if (claimedFrom && sessionId) {
        await base44.entities.ScanSession.update(sessionId, { status: claimedFrom }).catch(() => {});
      }
      notify.error(err?.message || "Could not save these items");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const saveForLater = async () => {
    if (pausing || savingRef.current) return;
    setPausing(true);
    try {
      const { session: current, list } = await ensureSession();
      const updates = [
        ...list.filter((detection) => detection.dbId).map((detection) => ({ id: detection.dbId, ...persistable(detection) })),
        ...removedDbIds.map((id) => ({ id, review_status: "dismissed" })),
      ];
      if (updates.length) await base44.entities.ScanDetection.bulkUpdate(updates);
      await base44.entities.ScanSession.update(current.id, { status: "paused", detection_count: list.length });
      await queryClient.invalidateQueries({ queryKey: ["scan-sessions"] });
      notify.info("Saved for later. Reopen it from your home screen.");
      navigate({ to: "/" });
    } catch (err) {
      notify.error(err?.message || "Could not save this scan for later");
    } finally {
      setPausing(false);
    }
  };

  const reset = () => {
    setPhase("capture");
    setFiles([]);
    setDetections([]);
    sessionRef.current = null;
    dbIdRef.current = new Map();
    setSession(null);
    setRemovedDbIds([]);
    setError(null);
    setFailures([]);
    setSavingNow({});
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
        subtitle="Cards, slabs and sealed products, several to a photo."
      />

      <ModeSwitch mode={mode} onChange={setMode} />

      {phase === "capture" ? (
        <>
          <GlassSurface className="p-6">
            <div className="flex flex-col items-center rounded-[22px] border border-dashed border-[var(--line-strong)] px-5 py-10 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand/15 text-brand-deep dark:text-brand">
                {mode === "lookup" ? <Search className="h-6 w-6" strokeWidth={1.6} /> : <Camera className="h-6 w-6" strokeWidth={1.6} />}
              </span>
              <h2 className="mt-4 text-[15px] font-semibold text-ink">
                {mode === "lookup" ? "Check a card before you buy" : "Frame the objects"}
              </h2>
              <p className="mt-1.5 max-w-xs text-[12.5px] leading-relaxed text-ink-soft">
                {mode === "lookup"
                  ? "See whether you own it, whether it fills a gap in a set, and how an asking price compares with the market."
                  : "Lay cards flat, keep labels and barcodes facing the camera, and avoid glare. A whole binder page works too."}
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
                Up to {MAX_SCAN_PHOTOS} photos per scan. Uploads are stored privately.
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
                  <p className="eyebrow">
                    {files.length} of {MAX_SCAN_PHOTOS} photographs
                  </p>
                  <button
                    type="button"
                    onClick={() => setFiles([])}
                    className="focus-ring min-h-[32px] text-[11.5px] font-semibold text-ink-muted hover:text-ink"
                  >
                    Clear
                  </button>
                </div>
                <div className="mt-2 flex gap-2 overflow-x-auto no-scrollbar">
                  {files.map((entry) => (
                    <div key={entry.key} className="relative shrink-0">
                      <img src={entry.preview} alt="" className="h-24 w-24 rounded-xl object-cover" />
                      <button
                        type="button"
                        onClick={() => setFiles((prev) => prev.filter((item) => item.key !== entry.key))}
                        className="focus-ring absolute -right-1.5 -top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-brand-deep text-white"
                        aria-label="Remove photograph"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
                <GlassButton className="mt-4 w-full" onClick={startScan} disabled={Boolean(busy)}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : mode === "lookup" ? <Search className="h-4 w-4" /> : <Check className="h-4 w-4" />}
                  {busy ? progress || "Working…" : mode === "lookup" ? "Look it up" : "Identify these objects"}
                </GlassButton>
              </div>
            ) : busy === "resume" ? (
              <p className="mt-4 flex items-center justify-center gap-2 text-[12px] text-ink-soft">
                <Loader2 className="h-4 w-4 animate-spin" /> {progress}
              </p>
            ) : null}

            {error ? (
              <div className="mt-4 rounded-2xl bg-negative/10 px-3 py-2.5 text-[12px] leading-relaxed text-negative" role="alert">
                {error}
                {files.length ? (
                  <button type="button" onClick={startScan} className="ml-2 font-semibold underline underline-offset-2">
                    Retry
                  </button>
                ) : null}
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
            Recognition reads printed text and matches it against the catalogue. It cannot see inside a sealed product,
            and it will never invent a card it cannot read.
          </p>
        </>
      ) : (
        <>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[12.5px] text-ink-soft" aria-live="polite">
              {detections.length
                ? `${detections.length} object${detections.length === 1 ? "" : "s"} found`
                : "No objects found"}
            </p>
            <button
              type="button"
              onClick={reset}
              className="focus-ring inline-flex min-h-[36px] items-center gap-1.5 rounded-full text-[11.5px] font-semibold text-ink-muted hover:text-ink"
            >
              <RotateCcw className="h-3.5 w-3.5" /> New scan
            </button>
          </div>

          {failures.length ? (
            <div className="mb-3 rounded-2xl bg-warning/10 px-3 py-2.5 text-[11.5px] leading-relaxed text-warning">
              {failures.length} photograph{failures.length === 1 ? "" : "s"} could not be read. Try a closer, brighter
              shot of only those objects.
            </div>
          ) : null}

          <ScanSummary analysis={analysis} mode={mode} partial={insights.data?.partial} />

          {detections.length ? (
            <div className="space-y-2.5">
              {detections.map((detection) => (
                <ScanReviewCard
                  key={detection.key}
                  detection={detection}
                  mode={mode}
                  insight={analysis.byKey[detection.key] || null}
                  insightState={insightStateFor(detection)}
                  onChange={(patch) => patchDetection(detection.key, patch)}
                  onRemove={() => removeDetection(detection.key)}
                  onSearch={() => setPickerFor(detection.key)}
                  onSaveNow={(status) => saveNow(detection, status)}
                  savingNow={savingNow[detection.key] || null}
                  onRetryInsights={() => insights.refetch()}
                  onMarkCopy={markCopy}
                  busyCopyId={busyCopyId}
                />
              ))}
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

          {mode === "lookup" ? (
            <div className="mt-5 space-y-2">
              <p className="text-center text-[11.5px] text-ink-muted">
                Nothing from this scan is saved unless you add it.
              </p>
              <div className="flex gap-2">
                <GlassButton className="flex-1" onClick={reset}>
                  <Camera className="h-4 w-4" /> Scan another
                </GlassButton>
                {pendingSave.length > 1 ? (
                  <GlassButton variant="glass" className="flex-1" onClick={() => setMode("add")}>
                    Review to add all
                  </GlassButton>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="mt-5 space-y-2">
              <GlassButton
                className={`w-full ${saving ? "sleeve-shimmer relative overflow-hidden" : ""}`}
                onClick={confirmAll}
                disabled={saving || !pendingSave.length || blockers > 0}
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {saving
                  ? "Saving…"
                  : blockers
                    ? `Confirm ${blockers} uncertain ${blockers === 1 ? "item" : "items"} first`
                    : `Save ${totalQty} item${totalQty === 1 ? "" : "s"}`}
              </GlassButton>
              <div className="flex gap-2">
                <GlassButton variant="glass" className="flex-1" onClick={() => setManualOpen(true)}>
                  <Plus className="h-4 w-4" /> Add a missed item
                </GlassButton>
                <GlassButton variant="outline" className="flex-1" onClick={saveForLater} disabled={pausing || saving}>
                  {pausing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save for later
                </GlassButton>
              </div>
            </div>
          )}
        </>
      )}

      <CandidatePicker
        open={Boolean(pickerFor)}
        onOpenChange={(open) => setPickerFor(open ? pickerFor : null)}
        initialTerm={picker?.card?.name || picker?.extracted?.card_name || picker?.title || ""}
        title="Choose the correct print"
        onPick={(card) =>
          patchDetection(pickerFor, {
            card,
            quality: "matched",
            reason: null,
            confirmed: true,
            candidates: [card],
            title: "",
            kind: picker?.kind === "graded_card" ? "graded_card" : "raw_card",
          })
        }
      />

      <ItemFormSheet open={manualOpen} onOpenChange={setManualOpen} onSave={addManualItem} title="Add a missed item" />
    </div>
  );
}
