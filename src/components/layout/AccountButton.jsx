import { Link } from "@tanstack/react-router";
import { useAuth } from "@/lib/AuthContext";

export default function AccountButton() {
  const { user, isAuthenticated, navigateToLogin, isLoadingAuth } = useAuth();

  if (isLoadingAuth) {
    return <div className="h-10 w-10 animate-pulse rounded-full bg-[var(--line)]" />;
  }

  if (!isAuthenticated) {
    return (
      <button
        type="button"
        onClick={() => navigateToLogin()}
        className="glass focus-ring h-10 rounded-full px-4 text-[12.5px] font-semibold text-ink"
      >
        Sign in
      </button>
    );
  }

  const initials = (user?.full_name || user?.email || "?")
    .split(/[\s@]+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <Link
      to="/settings"
      aria-label="Your settings"
      className="glass focus-ring flex h-10 w-10 items-center justify-center rounded-full text-[12px] font-bold text-ink"
    >
      {initials}
    </Link>
  );
}