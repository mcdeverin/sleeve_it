import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { BellRing, CheckCheck } from "lucide-react";
import GlassSurface from "@/components/glass/GlassSurface";
import GlassButton from "@/components/glass/GlassButton";
import GlassToolbar from "@/components/glass/GlassToolbar";
import EmptyState from "@/components/common/EmptyState";
import NotificationRow from "@/components/notifications/NotificationRow";
import { notificationsQueryKey, useNotifications } from "@/hooks/useNotifications";
import { useAuth } from "@/lib/AuthContext";
import { base44 } from "@/api/base44Client";

export const Route = createFileRoute("/_authed/notifications")({
  head: () => ({ meta: [{ title: "Alerts — Sleeve It" }] }),
  component: NotificationsPage,
});

function NotificationsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data = [], isLoading } = useNotifications();
  const unread = data.filter((item) => !item.read).length;

  const refresh = () => queryClient.invalidateQueries({ queryKey: notificationsQueryKey(user?.id) });

  const open = async (notification) => {
    if (!notification.read) {
      await base44.entities.Notification.update(notification.id, { read: true });
      refresh();
    }
    if (notification.link) navigate({ to: notification.link });
  };

  const markAll = async () => {
    await base44.entities.Notification.updateMany(
      { user_id: user?.id, read: false },
      { $set: { read: true } }
    );
    refresh();
  };

  return (
    <div className="animate-fade-up">
      <GlassToolbar
        eyebrow="Alerts"
        title="What changed"
        subtitle={
          unread ? `${unread} unread alert${unread === 1 ? "" : "s"}` : "Everything here has been read"
        }
        right={
          unread ? (
            <GlassButton variant="glass" size="sm" onClick={markAll}>
              <CheckCheck className="h-4 w-4" />
              Mark all
            </GlassButton>
          ) : null
        }
      />

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="h-16 animate-pulse rounded-[20px] bg-[var(--canvas-deep)]" />
          ))}
        </div>
      ) : data.length ? (
        <GlassSurface className="px-4 py-1">
          {data.map((notification) => (
            <NotificationRow key={notification.id} notification={notification} onOpen={open} />
          ))}
        </GlassSurface>
      ) : (
        <EmptyState
          icon={BellRing}
          title="No alerts yet"
          description="Sleeve It checks for new set releases and market moves once a day. Anything worth knowing lands here."
          action={
            <GlassButton as={Link} to="/settings" variant="outline">
              Choose what you get
            </GlassButton>
          }
        />
      )}

      <p className="mt-4 text-center text-[10.5px] leading-relaxed text-ink-muted">
        Checked once a day.{" "}
        <Link to="/settings" className="underline decoration-[var(--line-strong)] underline-offset-2">
          Change what you receive
        </Link>
      </p>
    </div>
  );
}