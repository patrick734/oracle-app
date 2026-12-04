import { SITE } from "@/config/site";

/** The Oracle mark: an eye (violet, the iris cut out) with an orange pupil. Drawn on a 64 grid. */
export const EYE = "M4 32C12 18 22 12 32 12s20 6 28 20c-8 14-18 20-28 20S12 46 4 32zM32 19a13 13 0 1 0 0 26a13 13 0 1 0 0-26z";
export const PUPIL = "M32 25a7 7 0 1 0 0 14a7 7 0 1 0 0-14z";

export function LogoMark({ size = 32, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" style={glow ? { filter: "drop-shadow(0 0 10px rgba(192,132,252,0.45))" } : undefined}>
      <path d={EYE} fill="#C084FC" fillRule="evenodd" />
      <path d={PUPIL} fill="#FB923C" />
    </svg>
  );
}

/** The brand name as a logo, in violet. */
export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`font-semibold tracking-tight text-gold ${className}`}>{SITE.brand.name}</span>;
}
