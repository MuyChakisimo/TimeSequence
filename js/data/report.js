// What a meeting looked like: how long each part was meant to be and how long it
// took. Made from the run that the timer engine kept (see `used` there).
//
// { id, name, startedAt, endedAt, pausedSec, rows: [{ title, planned, used }], gaps }
// `used` is null for a part that was never reached. Transitions go together in `gaps`.

const toSeconds = (ms) => Math.round(ms / 1000);

export function buildReport({ sequence, run }) {
  const row = ({ id, title, seconds }) => ({
    title,
    planned: run.planned[id] ?? run.frozen[id] ?? seconds,
    used: id in run.used ? toSeconds(run.used[id]) : null,
  });
  const gaps = sequence.parts.filter((part) => part.transition).map(row);
  const sum = (key) => gaps.reduce((total, gap) => total + (gap[key] ?? 0), 0);
  const counted = Object.values(run.used).reduce((total, ms) => total + ms, 0);

  return {
    id: String(run.startedAt),
    name: sequence.name,
    startedAt: run.startedAt,
    endedAt: run.endedAt - (run.used.extra ?? 0), // the time saved is not part of the meeting
    pausedSec: Math.max(0, toSeconds(run.endedAt - run.startedAt - counted)),
    rows: sequence.parts.filter((part) => !part.transition).map(row),
    gaps: gaps.length ? { count: gaps.length, planned: sum("planned"), used: sum("used") } : null,
  };
}

export function reportTotals({ rows, gaps }) {
  const all = gaps ? [...rows, gaps] : rows;
  const sum = (key) => all.reduce((total, row) => total + (row[key] ?? 0), 0);
  return { planned: sum("planned"), used: sum("used") };
}
