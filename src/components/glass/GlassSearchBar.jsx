import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export default function GlassSearchBar({
  value,
  onChange,
  onSubmit,
  placeholder = "Search the catalogue",
  className,
  autoFocus = false,
}) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit?.();
      }}
      className={cn("glass flex items-center gap-2.5 rounded-full px-4 py-2.5", className)}
    >
      <Search className="h-[18px] w-[18px] shrink-0 text-ink-muted" strokeWidth={1.8} />
      <input
        value={value}
        autoFocus={autoFocus}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        enterKeyHint="search"
        className="min-w-0 flex-1 bg-transparent text-[15px] text-ink placeholder:text-ink-muted focus:outline-none"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="focus-ring rounded-full p-1 text-ink-muted hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}
    </form>
  );
}