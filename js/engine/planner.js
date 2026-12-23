// Turns a sequence into the exact list of countdowns to run: "auto" parts get
// an even share of whatever time is left before the max time.
//
// `frozen` holds the seconds of segments that already started, so editing a
// later part never rewrites the past.

import { createPart } from "./sequence.js";

export const MIN_AUTO_SECTION = 120; // an automatic section (a song) never shrinks below this
const AUTO_WITHOUT_LIMIT = { section: 300, transition: 60 };

// Gives each part an even share; spare seconds go one each to the first ones.
function share(parts, seconds, times) {
  parts.forEach((part, i) => {
    times.set(part.id, Math.floor(seconds / parts.length) + (i < seconds % parts.length ? 1 : 0));
  });
}

export function buildPlan({ parts, limitSec = 0 }, frozen = {}) {
  const times = new Map(parts.map((part) => [part.id, frozen[part.id] ?? part.seconds]));
  const open = parts.filter((part) => part.auto && !(part.id in frozen));
  const sections = open.filter((part) => !part.transition);
  const transitions = open.filter((part) => part.transition);

  open.forEach((part) => times.set(part.id, 0));
  if (!limitSec) {
    sections.forEach((part) => times.set(part.id, AUTO_WITHOUT_LIMIT.section));
    transitions.forEach((part) => times.set(part.id, AUTO_WITHOUT_LIMIT.transition));
  } else if (open.length) {
    const spare = Math.max(0, limitSec - sum(times));
    if (!sections.length || spare / open.length >= MIN_AUTO_SECTION) {
      share(open, spare, times);
    } else {
      const forSections = Math.max(MIN_AUTO_SECTION * sections.length, transitions.length ? 0 : spare);
      share(sections, forSections, times);
      share(transitions, Math.max(0, spare - forSections), times);
    }
  }

  const total = sum(times);
  return {
    times, // id -> seconds, for every part
    // What actually runs: an empty transition is skipped
    segments: parts
      .map((part) => ({ ...part, kind: part.transition ? "gap" : "part", seconds: times.get(part.id) }))
      .filter((segment) => segment.kind === "part" || segment.seconds > 0),
    total,
    limitSec,
    overBy: limitSec ? Math.max(0, total - limitSec) : 0,
    unused: limitSec ? Math.max(0, limitSec - total) : 0,
  };
}

const sum = (times) => [...times.values()].reduce((total, seconds) => total + seconds, 0);

// Spreads unused time between the sections: every pair of neighbors gets an
// automatic transition. Transitions with a time set by hand are kept, unless
// there is no other place to put the time.
export function autoFill(parts) {
  const filled = [];
  parts.forEach((part, i) => {
    filled.push(part);
    const next = parts[i + 1];
    if (next && !part.transition && !next.transition) filled.push(createPart({ transition: true, auto: true }));
  });
  if (filled.some((part) => part.auto)) return filled;
  return filled.map((part) => (part.transition ? { ...part, auto: true } : part));
}
