import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

export function useInventory(query = {}, { limit = 200, sort = "-created_date", enabled = true } = {}) {
  return useQuery({
    queryKey: ["inventory", query, sort, limit],
    enabled,
    queryFn: async () => {
      const page = await base44.entities.InventoryItem.filter(query, { sort, limit });
      return page.items || [];
    },
  });
}

export function useScanSessions(enabled = true) {
  return useQuery({
    queryKey: ["scan-sessions", "open"],
    enabled,
    queryFn: async () => {
      const page = await base44.entities.ScanSession.filter(
        { status: { $in: ["paused", "review"] } },
        { sort: "-created_date", limit: 5 }
      );
      return page.items || [];
    },
  });
}

export function useUserProfile(enabled = true) {
  return useQuery({
    queryKey: ["user-profile"],
    enabled,
    queryFn: async () => {
      const page = await base44.entities.UserProfile.filter({}, { limit: 1 });
      return page.items?.[0] || null;
    },
  });
}

export const collectionQueryKey = ["inventory"];