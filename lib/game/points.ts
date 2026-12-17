export const MIN_POINTS = 1;
export const MAX_POINTS = 5;

/** A whole number from 1 to 5. */
export const isValidPoints = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= MIN_POINTS && (n as number) <= MAX_POINTS;

/** Anything odd the AI returns is rounded and clamped to 1–5 (unreadable → 1). */
export function clampPoints(n: unknown): number {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? Math.min(MAX_POINTS, Math.max(MIN_POINTS, v)) : MIN_POINTS;
}
