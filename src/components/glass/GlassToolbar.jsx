import { cn } from "@/lib/utils";

export default function GlassToolbar({ eyebrow, title, subtitle, right, className, children }) {
  return (
    <header className={cn("mb-6 flex items-start justify-between gap-4", className)}>
      <div className="min-w-0">
        {eyebrow ? <p className="eyebrow mb-1.5">{eyebrow}</p> : null}
        {title ? <h1 className="text-[26px] font-semibold leading-tight text-ink">{title}</h1> : null}
        {subtitle ? <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">{subtitle}</p> : null}
        {children}
      </div>
      {right ? <div className="flex shrink-0 items-center gap-2">{right}</div> : null}
    </header>
  );
}