import { Link } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { useNotifications } from "@/hooks/useNotifications";

export default function NotificationBell() {
  const { data = [] } = useNotifications();
  const unread = data.filter((item) => !item.read).length;

  return (
    <Link
      to="/notifications"
      aria-label={unread ? `Alerts, ${unread} unread` : "Alerts"}
      className="focus-ring relative flex h-10 w-10 items-center justify-center rounded-full border border-[var(--line)] text-ink-soft transition-colors hover:text-ink"
    >
      <Bell className="h-[18px] w-[18px]" strokeWidth={1.8} />
      {unread ? (
        <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-ink px-1 text-[9px] font-bold leading-none text-white">
          {unread > 9 ? "9+" : unread}
        </span>
      ) : null}
    </Link>
  );
}