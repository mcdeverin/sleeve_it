import { ArrowUpRight, Bell, CalendarDays, TrendingDown, TrendingUp } from "lucide-react";
import { relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const TYPES = {
  new_release: { icon: CalendarDays, label: "New release" },
  value_spike: { icon: TrendingUp, label: "Value up" },
  value_drop: { icon: TrendingDown, label: "Value down" },
  system: { icon: Bell, label: "Update" },
};

export default function NotificationRow({ notification, onOpen }) {
  const meta = TYPES[notification.type] || TYPES.system;
  const Icon = meta.icon;

  return (
    <button
      type="button"
      onClick={() => onOpen(notification)}
      className="focus-ring flex w-full items-start gap-3 border-t border-[var(--line)] px-1 py-3.5 text-left first:border-t-0"
    >
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--line)] text-ink">
        <Icon className="h-4 w-4" strokeWidth={1.8} />
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span
            className={cn(
              "truncate text-[13.5px] text-ink",
              notification.read ? "font-medium" : "font-semibold"
            )}
          >
            {notification.title}
          </span>
          {notification.read ? null : <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-ink" />}
        </span>
        {notification.body ? (
          <span className="mt-0.5 block text-[12px] leading-relaxed text-ink-soft">
            {notification.body}
          </span>
        ) : null}
        <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
          {meta.label} · {relativeTime(notification.created_date) || "just now"}
        </span>
      </span>

      {notification.link ? (
        <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-ink-muted" strokeWidth={1.8} />
      ) : null}
    </button>
  );
}