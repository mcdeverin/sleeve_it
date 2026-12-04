import Artwork from "@/components/artwork/Artwork";
import { cn } from "@/lib/utils";

export default function EmptyState({ icon: Icon, artwork, title, description, action, className }) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-[26px] border border-dashed border-[var(--line-strong)] px-6 py-12 text-center",
        className
      )}
    >
      {artwork ? (
        <Artwork name={artwork} size="compact" className="mb-5" />
      ) : Icon ? (
        <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--canvas-deep)] text-ink">
          <Icon className="h-5 w-5" strokeWidth={1.7} />
        </span>
      ) : null}
      <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
      {description ? (
        <p className="mt-1.5 max-w-xs text-[12.5px] leading-relaxed text-ink-soft">{description}</p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}