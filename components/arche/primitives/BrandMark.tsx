import { useId } from "react";

/**
 * The Noctis mark: a white crescent inside a blue disc. The disc hides the identity; only the crescent shows,
 * as the proof shows only "a verified human". Same geometry as public/brand/noctis-mark.svg and the PNG assets.
 */
export function BrandMark({ size = 24, className = "" }: { size?: number; className?: string }) {
  const maskId = `noctis-moon-${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" className={`shrink-0 ${className}`}>
      <defs>
        <mask id={maskId}>
          <circle cx="32" cy="32" r="20" fill="#fff" />
          <circle cx="38.5" cy="27" r="17" fill="#000" />
        </mask>
      </defs>
      <circle cx="32" cy="32" r="32" fill="#0700ff" />
      <rect width="64" height="64" fill="#fff" mask={`url(#${maskId})`} />
    </svg>
  );
}
