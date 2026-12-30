// What a meeting looked like: how long each part was meant to be and how long it
// took. Made from the run that the timer engine kept (see `used` there).
//
// { id, name, startedAt, endedAt, pausedSec, rows: [{ title, planned, used, gap }], gaps }
// `used` is null for a part that was never reached. A transition that counts up or has a
// title has its own row (`gap`); the others go together in `gaps`, where `reached` is the planned time
// of the ones that were.

const toSeconds = (ms) => Math.round(ms / 1000);

export function buildReport({ sequence, run }) {
  const row = ({ id, title, seconds, transition }) => ({
    title,
    planned: run.planned[id] ?? run.frozen[id] ?? seconds,
    used: id in run.used ? toSeconds(run.used[id]) : null,
    ...(transition ? { gap: true } : {}),
  });
  const isGrouped = (part) => part.transition && !part.up && !part.title;
  const gaps = sequence.parts.filter(isGrouped).map(row);
  const sum = (key, list = gaps) => list.reduce((total, gap) => total + (gap[key] ?? 0), 0);
  const counted = Object.values(run.used).reduce((total, ms) => total + ms, 0);

  return {
    id: String(run.startedAt),
    name: sequence.name,
    startedAt: run.startedAt,
    endedAt: run.endedAt - (run.used.extra ?? 0), // the time saved is not part of the meeting
    pausedSec: Math.max(0, toSeconds(run.endedAt - run.startedAt - counted)),
    rows: sequence.parts.filter((part) => !isGrouped(part)).map(row),
    gaps: gaps.length ? { count: gaps.length, planned: sum("planned"), used: sum("used"), reached: sum("planned", gaps.filter((gap) => gap.used !== null)) } : null,
  };
}

// Seconds over (+) or under (-) the planned time, or null if it was never reached
export const difference = ({ planned, used, reached = planned }) => (used === null ? null : used - reached);

export function reportTotals({ rows, gaps }) {
  const all = gaps ? [...rows, gaps] : rows;
  const sum = (value) => all.reduce((total, row) => total + (value(row) ?? 0), 0);
  return { planned: sum((row) => row.planned), used: sum((row) => row.used), difference: sum(difference) };
}
