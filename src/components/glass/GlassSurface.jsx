import { cn } from "@/lib/utils";

/**
 * The base translucent surface. Use sparingly: navigation, overlays,
 * floating controls and contextual actions.
 */
export default function GlassSurface({
  as: Tag = "div",
  tone = "default",
  inset = false,
  className,
  children,
  ...rest
}) {
  return (
    <Tag
      className={cn(
        "glass rounded-[26px]",
        tone === "strong" && "glass-strong",
        tone === "quiet" && "glass-quiet",
        inset && "shadow-none",
        className
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}