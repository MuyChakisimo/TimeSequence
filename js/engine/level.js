// How urgent the current countdown is. Drives the color of the timer and bar.
//   calm -> warn -> danger (last minute) -> over
// Short timers use a share of their own length so they don't start out red.
export function getLevel({ status, phase, overtime, countsUp, leftMs, durationMs }) {
  if (countsUp) return "calm"; // it has no time limit
  if (phase === "over" || overtime) return "over";
  if (status === "done") return "over";
  if (!durationMs) return "calm";
  if (leftMs <= Math.min(60_000, durationMs * 0.25)) return "danger";
  if (leftMs <= Math.min(180_000, durationMs * 0.5)) return "warn";
  return "calm";
}
