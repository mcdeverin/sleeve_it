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
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[calc(env(safe-area-inset-bottom)+12px)]">
      <nav
        aria-label="Primary"
        className="glass pointer-events-auto flex w-full max-w-[430px] items-center justify-between gap-0.5 rounded-[28px] px-2 py-2"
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
                className="focus-ring -mt-7 flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-full bg-brand-deep text-white shadow-[0_18px_32px_-14px_rgba(38,59,50,0.9)] transition-transform duration-200 active:scale-95"
              >
                <Icon className="h-[24px] w-[24px]" strokeWidth={1.7} />
              </Link>
            );
          }

          return (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "focus-ring flex flex-1 flex-col items-center gap-1 rounded-[20px] py-2 text-[10px] font-semibold tracking-[0.01em] transition-colors duration-200",
                active ? "bg-[var(--seg-selected)] text-ink" : "text-ink-soft"
              )}
            >
              <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2 : 1.6} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}