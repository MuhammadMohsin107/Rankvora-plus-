/**
 * The one usage meter (backend plan 3.10), used by the backend and the screens.
 * ok: under 85% · near: 85% to under 100% · reached: exactly full, new use is refused ·
 * over: above the limit (only after a downgrade or override; nothing is deleted, new use is refused).
 */
export type MeterState = "ok" | "near" | "reached" | "over";

export const NEAR_LIMIT_SHARE = 0.85;

export function meterState(used: number, limit: number): MeterState {
  if (used > limit) return "over";
  if (used === limit) return "reached";
  return used >= limit * NEAR_LIMIT_SHARE ? "near" : "ok";
}

export function meter(used: number, limit: number) {
  return { used, limit, state: meterState(used, limit) };
}
