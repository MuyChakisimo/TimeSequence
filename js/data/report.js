// What a meeting looked like: how long each part was meant to be and how long it
// took. Made from the run that the timer engine kept (see `used` there).
//
// { id, name, limitSec, startedAt, endedAt, pausedSec, rows: [{ title, planned, used, gap, assigned }], gaps }
// `used` is null for a part that was never reached. A transition that counts up or has a
// title has its own row (`gap`); the others go together in `gaps`, where `reached` is the planned time
// of the ones that were.
// Only a transition with a time of its own (`assigned`: it is locked and does not count up)
// is compared with it. For the others, the report just says how long they took.
// `limitSec` is the max time of the sequence (0 if it has none; missing in older reports).

import { formatClock, formatDuration, formatSigned } from "../core/time.js";

const toSeconds = (ms) => Math.round(ms / 1000);

const isAssigned = (part) => !part.auto && !part.up;

export function buildReport({ sequence, run }) {
  const row = (part) => ({
    title: part.title,
    planned: run.planned[part.id] ?? run.frozen[part.id] ?? part.seconds,
    used: part.id in run.used ? toSeconds(run.used[part.id]) : null,
    ...(part.transition ? { gap: true, assigned: isAssigned(part) } : {}),
  });
  const plain = sequence.parts.filter((part) => part.transition && !part.up && !part.title);
  const anyAuto = plain.some((part) => part.auto);
  // Next to automatic ones, those with an assigned time get their own row
  const isGrouped = (part) => plain.includes(part) && part.auto === anyAuto;
  const gaps = sequence.parts.filter(isGrouped).map(row);
  const sum = (key, list = gaps) => list.reduce((total, gap) => total + (gap[key] ?? 0), 0);
  const counted = Object.values(run.used).reduce((total, ms) => total + ms, 0);

  return {
    id: String(run.startedAt),
    name: sequence.name,
    limitSec: sequence.limitSec,
    startedAt: run.startedAt,
    endedAt: run.endedAt - (run.used.extra ?? 0), // the time saved is not part of the meeting
    pausedSec: Math.max(0, toSeconds(run.endedAt - run.startedAt - counted)),
    rows: sequence.parts.filter((part) => !isGrouped(part)).map(row),
    gaps: gaps.length
      ? {
          count: gaps.length,
          planned: anyAuto ? null : sum("planned"),
          used: sum("used"),
          reached: anyAuto ? null : sum("planned", gaps.filter((gap) => gap.used !== null)),
        }
      : null,
  };
}

// The time to compare with, or null for a transition without one (also in older reports)
const assignedTime = ({ gap, assigned, planned }) => (gap && !assigned ? null : planned);

// Seconds over (+) or under (-) the planned time, or null if there is nothing to compare
export function difference(row) {
  const planned = assignedTime(row);
  return row.used === null || planned === null ? null : row.used - (row.reached ?? planned);
}

// The whole sequence is compared with its max time or, without one, with what was assigned.
export function reportTotals({ rows, gaps, limitSec }) {
  const all = gaps ? [...rows, gaps] : rows;
  const sum = (value) => all.reduce((total, row) => total + (value(row) ?? 0), 0);
  const used = sum((row) => row.used);
  if (limitSec) return { planned: limitSec, used, difference: used - limitSec };
  return { planned: sum(assignedTime), used, difference: sum(difference) };
}

// The three times of a line as text: "—" for what was never reached, and nothing at all
// where no time was assigned.
export function reportTimes({ planned, used, change }) {
  const missing = planned === null ? "" : "—";
  return [
    planned === null ? "" : formatDuration(planned),
    used === null ? "—" : formatDuration(used),
    change === null ? missing : formatSigned(change),
  ];
}

// What a report says, for the screen and the PDF: its day, its hours and its lines.
// kind: part | gap (a transition without a title) | total
// `planned`, `used` and `change` are ready to show with `reportTimes`.
export function describeReport(report, { t, locale }) {
  const day = new Date(report.startedAt).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const line = (kind, title, row, change = difference(row)) => ({ kind, title, planned: assignedTime(row), used: row.used, change });
  const { rows, gaps } = report;
  const totals = reportTotals(report);
  return {
    name: report.name || t("untitled"),
    day: day.charAt(0).toUpperCase() + day.slice(1),
    hours: `${formatClock(report.startedAt)} – ${formatClock(report.endedAt)}`,
    lines: [
      ...rows.map((row) => (row.gap && !row.title ? line("gap", t("transition"), row) : line("part", row.title || t("untitled"), row))),
      ...(gaps ? [line("part", `${t("transitions")} (${gaps.count})`, gaps)] : []),
      line("total", t("total"), totals, totals.difference),
    ],
    paused: report.pausedSec ? `${t("reportPaused")}: ${formatDuration(report.pausedSec)}` : "",
  };
}
