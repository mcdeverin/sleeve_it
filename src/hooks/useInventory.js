import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";

// Every inventory read is filtered to the signed-in collector: an admin's access
// rules can read everyone's records, and a collection must only ever show its owner's.
export function useInventory(query = {}, { limit = 200, sort = "-created_date", enabled = true } = {}) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["inventory", user?.id, query, sort, limit],
    enabled: enabled && Boolean(user?.id),
    queryFn: async () => {
      const page = await base44.entities.InventoryItem.filter({ ...query, created_by_id: user.id }, { sort, limit });
      return page.items || [];
    },
  });
}

export function useScanSessions(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["scan-sessions", "open", user?.id],
    enabled: enabled && Boolean(user?.id),
    queryFn: async () => {
      const page = await base44.entities.ScanSession.filter(
        { status: { $in: ["paused", "review"] }, created_by_id: user.id },
        { sort: "-created_date", limit: 5 }
      );
      return page.items || [];
    },
  });
}

export function useUserProfile(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["user-profile", user?.id],
    enabled: enabled && Boolean(user?.id),
    queryFn: async () => {
      // Scoped to the signed-in user: an admin's access rules can read every profile.
      const page = await base44.entities.UserProfile.filter({ created_by_id: user.id }, { limit: 1 });
      return page.items?.[0] || null;
    },
  });
}

export const collectionQueryKey = ["inventory"];
