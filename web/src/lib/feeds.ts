import { amount } from "./format";

export type Sample = { time: number; tick: number; cumulative: bigint };

export const toSample = (x: unknown): Sample => {
  const s = x as Record<string, unknown>;
  return { time: Number(s.time), tick: Number(s.tick), cumulative: s.cumulative as bigint };
};

/** How many coins a price is quoted per, so that a tiny per-coin price still reads well: 1, 1K, 1M or 1B. */
const SCALES: [bigint, string][] = [
  [1n, ""],
  [1_000n, "1K"],
  [1_000_000n, "1M"],
  [1_000_000_000n, "1B"],
];

/** Picks the smallest quote size at which `priceE18` (HYPE per coin) is at least 0.001 HYPE. */
export function scaleFor(priceE18: bigint | undefined): [bigint, string] {
  if (!priceE18) return SCALES[2];
  for (const s of SCALES) if (priceE18 * s[0] >= 10n ** 15n) return s;
  return SCALES[SCALES.length - 1];
}

/** "0.0423" HYPE for `scale` coins. */
export const priceText = (priceE18: bigint | undefined, scale: bigint) => (priceE18 == null ? "—" : amount(priceE18 * scale, 18, 4));

/** The percent change from `a` to `b`. */
export const change = (a: bigint | undefined, b: bigint | undefined) => (a && b ? (Number(((b - a) * 100_000n) / a) / 1000).toFixed(2) : null);

export function agoText(t: number, now: number) {
  const s = Math.max(0, now - t);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m ago`;
  return `${Math.floor(s / 86_400)}d ago`;
}

export const windowText = (s: number) => (s % 86_400 === 0 ? `${s / 86_400}d` : s % 3600 === 0 ? `${s / 3600}h` : `${Math.round(s / 60)}m`);
