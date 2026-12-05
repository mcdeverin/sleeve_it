/**
 * Scanner limits and review rules shared by the scan page and the server, so the
 * page never accepts more than the server will read.
 */

// Each photograph is one recognition call, so the limit also caps AI usage per scan.
export const MAX_SCAN_PHOTOS = 4;

export const SCAN_MODES = [
  { value: "lookup", label: "Look up", intent: "inspect", hint: "Identify and compare. Nothing is saved." },
  { value: "add", label: "Add to collection", intent: "collect", hint: "Review, then save what you confirm." },
];
export const modeFromIntent = (intent) => (intent === "inspect" ? "lookup" : "add");
export const intentFromMode = (mode) => (mode === "lookup" ? "inspect" : "collect");

// Why a detection needs the collector's eye before it can be saved.
export const REVIEW_REASONS = {
  ambiguous: "More than one print fits this photo. Confirm the exact print, or choose another.",
  low_confidence: "Some printed text could not be read clearly. Check the match before saving.",
  language: "This looks like a non-English card. The catalogue lists English prints, so check the match.",
  unidentified: "This could not be matched. Choose the card, name the item, or remove it.",
  sealed: "Sealed products are not in the card catalogue yet. Check the name before saving.",
};

/** Whether the collector must confirm a detection before it can be saved. */
export function needsConfirmation(detection) {
  if (detection.kind === "receipt") return false;
  if (detection.confirmed) return false;
  return detection.quality !== "matched";
}

/** Whether a detection has enough to be saved: a catalogue card, or a name. */
export function isSaveable(detection) {
  if (detection.kind === "receipt") return false;
  return Boolean(detection.card || String(detection.title || "").trim());
}
