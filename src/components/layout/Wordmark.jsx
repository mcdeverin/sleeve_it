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
      <span className="font-heading text-[26px] font-bold leading-none tracking-[-0.035em] text-ink">
        {APP.wordmark}
      </span>
    </Link>
  );
}