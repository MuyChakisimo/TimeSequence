// Turns a sequence into the exact list of countdowns to run. "auto" parts stretch
// or shrink together so everything adds up to the max time, each in proportion to
// its own length. Only transitions are automatic now; js/data/migrate.js still uses
// this for the automatic sections of older versions.
//
// `frozen` holds seconds that are already decided, so editing a later part never
// rewrites the past.

import { createPart } from "./sequence.js";

const MIN_AUTO_SECTION = 120;
const USUAL = { section: 300, transition: 60 }; // for auto parts without a length yet

const usualLength = (part) => part.seconds || (part.transition ? USUAL.transition : USUAL.section);
// Sections keep at least half their length, or 2 minutes. Transitions may vanish.
const shortest = (part) => (part.transition ? 0 : Math.min(MIN_AUTO_SECTION, Math.floor(usualLength(part) / 2)));

// Splits `seconds` between the parts, in proportion and without losing a second.
function split(parts, seconds) {
  const whole = parts.reduce((total, part) => total + usualLength(part), 0);
  const shares = parts.map((part) => Math.floor((seconds * usualLength(part)) / whole));
  const lost = seconds - shares.reduce((total, share) => total + share, 0);
  return shares.map((share, i) => share + (i < lost ? 1 : 0));
}

function shareOut(parts, seconds, times) {
  let open = parts;
  while (open.length) {
    const shares = split(open, Math.max(0, seconds));
    const tooShort = open.filter((part, i) => shares[i] < shortest(part));
    if (!tooShort.length) return open.forEach((part, i) => times.set(part.id, shares[i]));
    for (const part of tooShort) {
      times.set(part.id, shortest(part));
      seconds -= shortest(part);
    }
    open = open.filter((part) => !tooShort.includes(part));
  }
}

// While running: what each `live` section gets of the time that is left. Never more
// than its own time; with less than that, they share it in proportion, down to
// nothing. Returns id -> seconds.
export function shareLive(parts, seconds) {
  const whole = parts.reduce((total, part) => total + part.seconds, 0);
  const shares = seconds >= whole ? parts.map((part) => part.seconds) : split(parts, Math.max(0, seconds));
  return Object.fromEntries(parts.map((part, i) => [part.id, shares[i]]));
}

export function buildPlan({ parts, limitSec = 0 }, frozen = {}) {
  const times = new Map(parts.map((part) => [part.id, frozen[part.id] ?? part.seconds]));
  const open = parts.filter((part) => part.auto && !(part.id in frozen));
  open.forEach((part) => times.set(part.id, limitSec ? 0 : usualLength(part)));
  if (limitSec) shareOut(open, limitSec - sum(times), times);

  const total = sum(times);
  return {
    times, // id -> seconds, for every part
    // What actually runs: an empty transition is skipped, unless it waits for Next
    segments: parts
      .map((part) => ({ ...part, kind: part.transition ? "gap" : "part", seconds: times.get(part.id) }))
      .filter((segment) => segment.kind === "part" || segment.seconds > 0 || segment.manual),
    total,
    limitSec,
    overBy: limitSec ? Math.max(0, total - limitSec) : 0,
    unused: limitSec ? Math.max(0, limitSec - total) : 0,
  };
}

const sum = (times) => [...times.values()].reduce((total, seconds) => total + seconds, 0);

// Spreads unused time between the sections: every pair of neighbors gets an
// automatic transition. Locked transitions are kept, unless there is no other
// place to put the time.
export function autoFill(parts) {
  const filled = [];
  parts.forEach((part, i) => {
    filled.push(part);
    const next = parts[i + 1];
    if (next && !part.transition && !next.transition) filled.push(createPart({ transition: true, auto: true }));
  });
  if (filled.some((part) => part.auto)) return filled;
  return filled.map((part) => (part.transition && !part.title ? { ...part, auto: true } : part));
}
