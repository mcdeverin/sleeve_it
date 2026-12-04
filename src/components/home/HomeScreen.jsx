import { useAuth } from "@/lib/AuthContext";
import { useInventory, useScanSessions } from "@/hooks/useInventory";
import WelcomeScreen from "@/components/home/WelcomeScreen";
import DashboardHome from "@/components/home/DashboardHome";

export default function HomeScreen() {
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const { data: items = [], isLoading } = useInventory(
    { status: { $ne: "archived" } },
    { enabled: isAuthenticated }
  );
  const { data: sessions = [] } = useScanSessions(isAuthenticated);

  if (isLoadingAuth) {
    return (
      <div className="space-y-4 pt-6">
        <div className="h-8 w-40 animate-pulse rounded-full bg-[var(--line)]" />
        <div className="h-64 animate-pulse rounded-[26px] bg-[var(--line)]" />
      </div>
    );
  }

  if (!isAuthenticated) return <WelcomeScreen />;

  return <DashboardHome items={items} sessions={sessions} loading={isLoading} />;
}