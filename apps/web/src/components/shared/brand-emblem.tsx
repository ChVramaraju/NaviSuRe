import Image from "next/image";
import { cn } from "@/lib/cn";

export interface BrandEmblemProps {
  className?: string;
  size?: "sm" | "md" | "lg";
  priority?: boolean;
}

const SIZE_CLASSES = {
  sm: "h-9 w-auto",
  md: "h-14 w-auto",
  lg: "h-24 w-auto",
} as const;

const IMAGE_SIZES = {
  sm: "60px",
  md: "92px",
  lg: "152px",
} as const;

/**
 * Renders the authoritative standalone NSR emblem (Image 1) honoring theme rules:
 * - Light Mode: approved transparent RGBA extraction (`nsr-emblem-light.png`).
 * - Dark Mode: unaltered original artwork (`nsr-emblem-original.png`) on a
 *   Warm Ivory (#F7F1EB) contained surface with Champagne Gold (#D8B991) trim.
 */
export function BrandEmblem({ className, size = "md", priority = false }: BrandEmblemProps) {
  return (
    <span className={cn("inline-flex items-center", className)}>
      {/* Light Mode: transparent RGBA derivative */}
      <Image
        src="/branding/nsr-emblem-light.png"
        alt="NaviSuRe NSR emblem"
        width={1536}
        height={1024}
        sizes={IMAGE_SIZES[size]}
        priority={priority}
        className={cn("object-contain dark:hidden", SIZE_CLASSES[size])}
      />

      {/* Dark Mode: unaltered original emblem on Warm Ivory contained backing */}
      <span className="hidden rounded-xl border border-[#D8B991]/70 bg-[#F7F1EB] p-1.5 shadow-sm dark:inline-flex dark:items-center dark:justify-center">
        <Image
          src="/branding/nsr-emblem-original.png"
          alt="NaviSuRe NSR emblem"
          width={1536}
          height={1024}
          sizes={IMAGE_SIZES[size]}
          priority={priority}
          className={cn("rounded-lg object-contain", SIZE_CLASSES[size])}
        />
      </span>
    </span>
  );
}
