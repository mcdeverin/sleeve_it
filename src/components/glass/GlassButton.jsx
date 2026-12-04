import { cn } from "@/lib/utils";

const VARIANTS = {
  primary:
    "bg-brand-deep text-white shadow-[0_14px_30px_-16px_rgba(38,59,50,0.85)] hover:brightness-110 active:brightness-95",
  glass: "glass text-ink hover:bg-[var(--glass-strong)]",
  outline: "border border-[var(--line-strong)] text-ink hover:bg-[var(--line)]",
  ghost: "text-ink-soft hover:text-ink hover:bg-[var(--line)]",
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