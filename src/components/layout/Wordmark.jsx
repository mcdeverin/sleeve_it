import { Link } from "@tanstack/react-router";
import { APP } from "@/config/app";
import { cn } from "@/lib/utils";

export default function Wordmark({ className, to = "/" }) {
  return (
    <Link
      to={to}
      className={cn("focus-ring inline-flex items-baseline gap-1.5 rounded-md", className)}
      aria-label={`${APP.name} home`}
    >
      <span className="text-[15px] font-bold uppercase tracking-[0.34em] text-ink">{APP.wordmark}</span>
      <span className="h-1.5 w-1.5 rounded-full bg-brand" aria-hidden />
    </Link>
  );
}