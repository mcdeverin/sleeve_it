import { useId } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * Rounded translucent segmented control with an elevated selected segment.
 */
export default function GlassSegmentedControl({ options, value, onChange, className, compact = false }) {
  const id = useId();

  return (
    <div
      role="tablist"
      className={cn("glass flex w-full items-center gap-1 rounded-full p-1", className)}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "focus-ring relative flex-1 whitespace-nowrap rounded-full font-semibold transition-colors duration-200",
              compact ? "px-2 py-1.5 text-[12px]" : "px-3 py-2 text-[13px]",
              active ? "text-ink" : "text-ink-soft hover:text-ink"
            )}
          >
            {active && (
              <motion.span
                layoutId={`seg-${id}`}
                className="absolute inset-0 -z-0 rounded-full bg-[var(--seg-selected)] shadow-[0_6px_16px_-8px_rgba(24,38,32,0.5)]"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            )}
            <span className="relative z-10">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}