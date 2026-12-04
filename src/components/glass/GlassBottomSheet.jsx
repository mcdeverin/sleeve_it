import { Drawer } from "vaul";
import { cn } from "@/lib/utils";

export default function GlassBottomSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
}) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-black/25 backdrop-blur-[2px]" />
        <Drawer.Content
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[88vh] w-full max-w-2xl flex-col rounded-t-[28px] border border-[var(--glass-border)] bg-[var(--glass-strong)] pb-[env(safe-area-inset-bottom)] shadow-glass outline-none backdrop-blur-2xl",
            className
          )}
        >
          <div className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-ink-muted/40" />
          <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-3">
            <div>
              <Drawer.Title className="text-[17px] font-semibold text-ink">{title}</Drawer.Title>
              {description ? (
                <Drawer.Description className="mt-0.5 text-[12.5px] text-ink-soft">
                  {description}
                </Drawer.Description>
              ) : null}
            </div>
            <Drawer.Close className="focus-ring rounded-full p-1.5 text-ink-muted hover:text-ink">
              <span className="sr-only">Close</span>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
                <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </Drawer.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">{children}</div>
          {footer ? (
            <div className="shrink-0 border-t border-[var(--line)] px-5 py-4">{footer}</div>
          ) : null}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}