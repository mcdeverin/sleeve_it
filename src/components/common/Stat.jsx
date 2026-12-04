import { cn } from "@/lib/utils";

export default function Stat({ label, value, hint, className }) {
  return (
    <div className={cn("rounded-[16px] border border-[var(--line)] bg-canvas px-3.5 py-3", className)}>
      <p className="text-[10.5px] font-medium text-ink-muted">{label}</p>
      <p className="mt-2 text-[21px] font-bold leading-none tracking-tight text-ink">{value}</p>
      {hint ? <p className="mt-1.5 text-[10.5px] leading-snug text-ink-muted">{hint}</p> : null}
    </div>
  );
}