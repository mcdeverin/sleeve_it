import { cn } from "@/lib/utils";

export default function Stat({ label, value, hint, className }) {
  return (
    <div className={cn("rounded-[20px] bg-[var(--line)]/40 px-4 py-3.5", className)}>
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">{label}</p>
      <p className="mt-1 text-[19px] font-semibold leading-none text-ink">{value}</p>
      {hint ? <p className="mt-1.5 text-[11px] leading-snug text-ink-muted">{hint}</p> : null}
    </div>
  );
}