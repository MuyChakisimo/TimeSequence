// Turns an editable sequence into the exact list of countdowns to run.
//   - adds a transition between two assignments in a row (transitions the user
//     placed by hand are ordinary items in `parts`)
//   - gives "auto" parts (songs) an equal share of whatever time is left
//   - reports when everything together goes past the limit
//
// `frozen` holds the seconds of segments that already started, so editing a
// later part never rewrites the past.

export const MIN_AUTO_SECONDS = 120; // a song never shrinks below this
export const DEFAULT_AUTO_SECONDS = 300; // used when there is no limit

const isAssignment = (part, usesSections) =>
  !part.auto && !part.transition && (!usesSections || part.section !== "none");

export function buildPlan(sequence, frozen = {}) {
  const { parts, limitSec = 0, gapSec = 0 } = sequence;
  const usesSections = parts.some((part) => part.section !== "none");
  const segments = [];

  parts.forEach((part, index) => {
    segments.push({ ...part, kind: part.transition ? "gap" : "part", seconds: frozen[part.id] ?? part.seconds });

    const next = parts[index + 1];
    const id = `gap:${part.id}`;
    const wanted =
      gapSec > 0 && next &&
      isAssignment(part, usesSections) && isAssignment(next, usesSections);
    if (wanted || id in frozen) {
      segments.push({ id, kind: "gap", title: "", section: "none", seconds: frozen[id] ?? gapSec });
    }
  });

  const open = segments.filter((s) => s.auto && !(s.id in frozen));
  const used = segments.reduce((sum, s) => sum + (open.includes(s) ? 0 : s.seconds), 0);
  if (open.length) {
    const spare = Math.max(limitSec - used, 0);
    const share = limitSec
      ? Math.max(MIN_AUTO_SECONDS, Math.floor(spare / open.length))
      : DEFAULT_AUTO_SECONDS;
    open.forEach((s) => (s.seconds = share));
    // Seconds lost to rounding go to the last one, so the total is exact.
    const rest = spare - share * open.length;
    if (limitSec && rest > 0) open.at(-1).seconds += rest;
  }

  const total = segments.reduce((sum, s) => sum + s.seconds, 0);
  return {
    segments,
    total,
    limitSec,
    autoSeconds: open[0]?.seconds ?? null,
    overBy: limitSec ? Math.max(0, total - limitSec) : 0,
    unused: limitSec ? Math.max(0, limitSec - total) : 0,
  };
}
