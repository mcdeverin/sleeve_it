import { Link, useRouterState } from "@tanstack/react-router";
import { Compass, Home, Layers, ScanLine, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { to: "/", label: "Home", icon: Home },
  { to: "/explore", label: "Explore", icon: Compass },
  { to: "/scan", label: "Scan", icon: ScanLine, center: true },
  { to: "/collection", label: "Collection", icon: Layers },
  { to: "/insights", label: "Insights", icon: TrendingUp },
];

export default function GlassNavigation() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[calc(env(safe-area-inset-bottom)+14px)]">
      <nav
        aria-label="Primary"
        className="pointer-events-auto flex w-full max-w-[430px] items-center justify-between rounded-[28px] border border-[var(--glass-border)] bg-[var(--glass)] px-2 py-2 shadow-[0_14px_34px_-22px_rgba(25,25,27,0.4)] backdrop-blur-xl backdrop-saturate-150"
      >
        {ITEMS.map((item) => {
          const active = item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
          const Icon = item.icon;

          if (item.center) {
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-label="Scan anything"
                className="focus-ring -mt-6 flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-full bg-brand-deep text-white shadow-[0_12px_26px_-10px_rgba(0,0,0,0.6)] transition-transform duration-200 active:scale-95"
              >
                <Icon className="h-[22px] w-[22px]" strokeWidth={1.9} />
              </Link>
            );
          }

          return (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "focus-ring flex min-h-[44px] flex-1 flex-col items-center justify-center gap-1 rounded-[20px] py-2 text-[9.5px] font-semibold transition-colors duration-200",
                active ? "text-ink" : "text-ink-muted"
              )}
            >
              <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.1 : 1.7} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}