import { SlidersHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";

export default function GlassFilter({ label, value, active, onClick, onClear, className }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-[12.5px] font-semibold transition-colors",
        active
          ? "border-transparent bg-brand-deep text-white"
          : "border-[var(--line)] bg-[var(--glass)] text-ink-soft backdrop-blur-xl hover:text-ink",
        className
      )}
    >
      <button type="button" onClick={onClick} className="focus-ring inline-flex items-center gap-1.5 rounded-full">
        {active ? null : <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.8} />}
        {value ? `${label}: ${value}` : label}
      </button>
      {active && onClear ? (
        <button
          type="button"
          onClick={onClear}
          aria-label={`Clear ${label} filter`}
          className="focus-ring rounded-full p-0.5 hover:bg-white/20"
        >
          <X className="h-3 w-3" />
        </button>
      ) : null}
    </span>
  );
}