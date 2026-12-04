import { Image } from "@/components/ui/image";
import { cn } from "@/lib/utils";
import { ARTWORK } from "./artwork-assets";

/**
 * Renders one piece of the Sleeve artwork library.
 *
 * Sizes follow the brand rules: compact empty states 120–160px, standard empty
 * states 160–220px, onboarding 200–280px, small contextual 64–96px. Artwork is
 * decorative, so it never announces itself to a screen reader.
 */
const SIZES = {
  inline: "h-[76px] w-[76px] rounded-[18px]",
  compact: "h-[136px] w-[136px] rounded-[22px]",
  standard: "h-[184px] w-[184px] rounded-[26px]",
  onboarding: "h-[240px] w-[240px] rounded-[32px]",
};

export default function Artwork({ name, size = "standard", className }) {
  const src = ARTWORK[name];
  if (!src) return null;

  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-white",
        SIZES[size],
        className
      )}
    >
      <Image src={src} alt="" fittingType="fit" className="h-full w-full" />
    </span>
  );
}