import { cn } from "@/lib/utils";

const VARIANTS = {
  primary:
    "bg-brand-deep text-white hover:opacity-90 active:opacity-80 shadow-[0_8px_20px_-14px_rgba(0,0,0,0.8)]",
  glass: "border border-[var(--line)] bg-[var(--glass)] text-ink hover:bg-[var(--canvas-deep)]",
  outline: "border border-[var(--line-strong)] text-ink hover:bg-[var(--track)]",
  ghost: "text-ink-soft hover:text-ink hover:bg-[var(--track)]",
  danger: "text-negative hover:bg-negative/10",
};

const SIZES = {
  sm: "h-9 px-4 text-[13px]",
  md: "h-11 px-5 text-sm",
  lg: "h-[52px] px-7 text-[15px]",
  icon: "h-11 w-11",
  "icon-sm": "h-9 w-9",
};

export default function GlassButton({
  as: Tag = "button",
  variant = "primary",
  size = "md",
  className,
  children,
  ...rest
}) {
  return (
    <Tag
      className={cn(
        "focus-ring inline-flex select-none items-center justify-center gap-2 rounded-full font-semibold transition-all duration-200 disabled:pointer-events-none disabled:opacity-45",
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}