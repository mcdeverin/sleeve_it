import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, Loader2, Upload } from "lucide-react";
import Artwork from "@/components/artwork/Artwork";
import GlassSurface from "@/components/glass/GlassSurface";
import GlassButton from "@/components/glass/GlassButton";
import GlassToolbar from "@/components/glass/GlassToolbar";
import { notify } from "@/components/glass/GlassToast";
import { CONDITIONS } from "@/lib/format";
import { useMoney } from "@/lib/MoneyContext";
import { formatCurrency } from "@/lib/money";
import { base44 } from "@/api/base44Client";
import { APP } from "@/config/app";

export const Route = createFileRoute("/_authed/import")({
  component: ImportPage,
});

const FIELDS = [
  { key: "title", label: "Name" },
  { key: "set_name", label: "Set" },
  { key: "card_number", label: "Number" },
  { key: "quantity", label: "Quantity" },
  { key: "condition", label: "Condition" },
  { key: "purchase_price", label: "Paid" },
  { key: "notes", label: "Notes" },
];

const GUESSES = {
  title: ["name", "card name", "card", "title", "product"],
  set_name: ["set", "set name", "expansion"],
  card_number: ["number", "no", "card number", "#"],
  quantity: ["quantity", "qty", "count", "copies"],
  condition: ["condition", "grade", "quality"],
  purchase_price: ["price", "paid", "cost", "purchase price", "value"],
  notes: ["notes", "note", "comment"],
};

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((entry) => entry.some((cell) => String(cell).trim() !== ""));
}

function normalizeCondition(value) {
  const raw = String(value || "").toLowerCase();
  if (!raw) return "not_assessed";
  if (raw.includes("nm") || raw.includes("near mint")) return "near_mint";
  if (raw.includes("lp") || raw.includes("lightly")) return "lightly_played";
  if (raw.includes("mp") || raw.includes("moderately")) return "moderately_played";
  if (raw.includes("hp") || raw.includes("heavily")) return "heavily_played";
  if (raw.includes("dmg") || raw.includes("damaged")) return "damaged";
  return "not_assessed";
}

function ImportPage() {
  const money = useMoney();
  const queryClient = useQueryClient();
  const [rows, setRows] = useState(null);
  const [headers, setHeaders] = useState([]);
  const [mapping, setMapping] = useState({});
  const [fileName, setFileName] = useState("");
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const readFile = async (file) => {
    setError(null);
    setResult(null);
    setFileName(file.name);
    const text = await file.text();
    const parsed = parseCsv(text);
    if (!parsed.length) {
      setError("That file had no readable rows.");
      return;
    }
    const header = parsed[0].map((cell) => String(cell).trim());
    const body = parsed.slice(1);
    setHeaders(header);
    setRows(body);

    const guessed = {};
    FIELDS.forEach((field) => {
      const candidates = GUESSES[field.key] || [];
      const index = header.findIndex((cell) =>
        candidates.includes(cell.toLowerCase().trim())
      );
      if (index >= 0) guessed[field.key] = index;
    });
    setMapping(guessed);
  };

  const preview = useMemo(() => {
    if (!rows) return [];
    return rows.slice(0, 6).map((row) => {
      const record = {};
      FIELDS.forEach((field) => {
        const index = mapping[field.key];
        record[field.key] = index != null && index >= 0 ? String(row[index] ?? "").trim() : "";
      });
      return record;
    });
  }, [rows, mapping]);

  const runImport = async () => {
    if (!rows?.length) return;
    setImporting(true);
    setError(null);
    try {
      const payload = rows
        .map((row) => {
          const get = (key) => {
            const index = mapping[key];
            return index != null && index >= 0 ? String(row[index] ?? "").trim() : "";
          };
          const title = get("title");
          if (!title) return null;
          const price = Number(get("purchase_price").replace(/[^0-9.]/g, ""));
          return {
            object_type: "custom",
            title,
            set_name: get("set_name") || null,
            card_number: get("card_number") || null,
            quantity: Math.max(1, Number(get("quantity")) || 1),
            condition: normalizeCondition(get("condition")),
            // Spreadsheet prices are read as the collector's currency and stored in dollars.
            purchase_price: Number.isFinite(price) && price > 0 ? money.toUsd(price) : null,
            purchase_currency: APP.currency,
            notes: get("notes") || null,
            status: "owned",
            verification: "unverified",
            confidence: "unidentified",
          };
        })
        .filter(Boolean);

      if (!payload.length) {
        setError("No rows had a name in the mapped column. Map a column to Name first.");
        return;
      }

      await base44.entities.InventoryItem.bulkCreate(payload);
      await queryClient.invalidateQueries({ queryKey: ["inventory"] });
      setResult({ imported: payload.length, skipped: rows.length - payload.length });
      notify.saved(`${payload.length} items imported`);
    } catch (err) {
      setError(err?.message || "The import failed. Nothing was saved.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="animate-fade-up">
      <Link
        to="/collection"
        className="focus-ring mb-5 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-soft hover:text-ink"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Collection
      </Link>

      <GlassToolbar
        eyebrow="Migration"
        title="Import a collection"
        subtitle="Bring a CSV from another app or a spreadsheet. Nothing is matched silently: everything arrives as an unverified custom record you can refine."
      />

      <GlassSurface className="p-6">
        <label className="flex cursor-pointer flex-col items-center rounded-[20px] border border-dashed border-[var(--line-strong)] px-5 py-10 text-center">
          <Artwork name="import" size="inline" />
          <span className="mt-3 text-[14px] font-semibold text-ink">
            {fileName || "Choose a CSV file"}
          </span>
          <span className="mt-1 text-[11.5px] text-ink-muted">
            First row should be column names. Commas or quoted fields.
          </span>
          <input
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) readFile(file);
              event.target.value = "";
            }}
          />
        </label>

        {error ? (
          <p className="mt-3 rounded-xl bg-negative/10 px-3 py-2 text-[12px] text-negative">{error}</p>
        ) : null}
      </GlassSurface>

      {rows ? (
        <>
          <GlassSurface className="mt-4 p-5">
            <p className="eyebrow mb-3">Map your columns</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {FIELDS.map((field) => (
                <label key={field.key} className="block">
                  <span className="text-[11.5px] font-medium text-ink-soft">{field.label}</span>
                  <select
                    value={mapping[field.key] ?? -1}
                    onChange={(event) =>
                      setMapping((prev) => ({ ...prev, [field.key]: Number(event.target.value) }))
                    }
                    className="mt-1 w-full rounded-xl border border-[var(--line-strong)] bg-transparent px-2 py-2 text-[12.5px] text-ink"
                  >
                    <option value={-1}>Not mapped</option>
                    {headers.map((header, index) => (
                      <option key={`${header}-${index}`} value={index}>
                        {header || `Column ${index + 1}`}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-ink-muted">
              {rows.length} rows read. Rows without a name in the mapped column are skipped and reported,
              never silently dropped.
            </p>
          </GlassSurface>

          <GlassSurface className="mt-4 overflow-hidden p-5">
            <p className="eyebrow mb-3">Preview</p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11.5px]">
                <thead>
                  <tr className="text-ink-muted">
                    <th className="py-1 pr-3 font-semibold">Name</th>
                    <th className="py-1 pr-3 font-semibold">Set</th>
                    <th className="py-1 pr-3 font-semibold">Qty</th>
                    <th className="py-1 pr-3 font-semibold">Condition</th>
                    <th className="py-1 font-semibold">Paid</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((row, index) => (
                    <tr key={index} className="border-t border-[var(--line)]">
                      <td className="py-1.5 pr-3 text-ink">{row.title || "—"}</td>
                      <td className="py-1.5 pr-3 text-ink-soft">{row.set_name || "—"}</td>
                      <td className="py-1.5 pr-3 text-ink-soft">{row.quantity || "1"}</td>
                      <td className="py-1.5 pr-3 text-ink-soft">
                        {CONDITIONS.find((c) => c.value === normalizeCondition(row.condition))?.label}
                      </td>
                      <td className="py-1.5 text-ink-soft">
                        {row.purchase_price ? formatCurrency(Number(row.purchase_price.replace(/[^0-9.]/g, "")), money.currency) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassSurface>

          <div className="mt-4">
            <GlassButton className="w-full" onClick={runImport} disabled={importing}>
              {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {importing ? "Importing…" : `Import ${rows.length} rows`}
            </GlassButton>
          </div>
        </>
      ) : null}

      {result ? (
        <GlassSurface className="mt-4 flex items-start gap-3 p-5">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-positive" />
          <div>
            <p className="text-[13px] font-semibold text-ink">{result.imported} items imported</p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-ink-soft">
              {result.skipped
                ? `${result.skipped} rows were skipped because they had no name. `
                : ""}
              They are marked unverified until you match them to the catalogue.
            </p>
            <Link
              to="/collection"
              className="mt-2 inline-block text-[12px] font-semibold text-ink underline decoration-[var(--line-strong)]"
            >
              Open collection
            </Link>
          </div>
        </GlassSurface>
      ) : null}
    </div>
  );
}