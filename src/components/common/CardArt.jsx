import { Image } from "@/components/ui/image";
import { Layers } from "lucide-react";
import { cn } from "@/lib/utils";

export default function CardArt({ src, alt, className, ratio = "aspect-[5/7]", rounded = "rounded-xl" }) {
  return (
    <div className={cn("relative overflow-hidden bg-[var(--canvas-deep)]", ratio, rounded, className)}>
      {src ? (
        <Image
          src={src}
          alt={alt || "Card artwork"}
          fittingType="fill"
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-ink-muted">
          <Layers className="h-6 w-6" strokeWidth={1.5} />
        </div>
      )}
    </div>
  );
}