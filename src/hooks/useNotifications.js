import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";

export const notificationsQueryKey = (userId) => ["notifications", userId || "anonymous"];

export function useNotifications(enabled = true) {
  const { user } = useAuth();
  const userId = user?.id || null;

  return useQuery({
    queryKey: notificationsQueryKey(userId),
    enabled: Boolean(enabled && userId),
    queryFn: async () => {
      const page = await base44.entities.Notification.filter(
        { user_id: userId },
        { sort: "-created_date", limit: 40 }
      );
      return page.items || [];
    },
  });
}