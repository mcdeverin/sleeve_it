import { Link } from "@tanstack/react-router";
import { APP } from "@/config/app";
import { cn } from "@/lib/utils";

export default function Wordmark({ className, to = "/" }) {
  return (
    <Link
      to={to}
      className={cn("focus-ring inline-flex items-baseline rounded-md", className)}
      aria-label={`${APP.name} home`}
    >
      <span className="font-display text-[24px] font-bold leading-none tracking-[-0.02em] text-ink">
        {APP.wordmark}
      </span>
    </Link>
  );
}