import { buildPlan } from "../engine/planner.js";
import { createPart, createSequence } from "../engine/sequence.js";
import { isSong, meetingRoles, withTransitions } from "./meeting.js";

// Brings sequences saved by older versions up to date.

// Everything a saved sequence needs. `transitionsAreAuto`: saved by 3.2 or later.
export function upgradeSequence(saved, { continueAtEnd = false, transitionsAreAuto = true } = {}) {
  const current = songsToTransitions(splitGaps(saved, continueAtEnd));
  if (!current?.parts?.some((part) => !("live" in part))) return current;
  return setRoles(transitionsAreAuto ? current : makeTransitionsAuto(current));
}

// Version 3.7 had songs as sections that counted up. Only transitions do that now.
function songsToTransitions(saved) {
  if (!saved?.parts?.some((part) => part.up && !part.transition)) return saved;
  return { ...saved, parts: saved.parts.map((part) => (part.up ? { ...part, transition: true } : part)) };
}

// The times as they were when sections could be automatic too
function oldTimes({ parts, limitSec }) {
  const old = parts.map((part) => ({ ...createPart(part), auto: Boolean(part.auto) }));
  return { old, times: buildPlan({ parts: old, limitSec: createSequence({ limitSec }).limitSec }).times };
}

// Before 3.3 a section could be "auto": its time was whatever was left. Now songs
// keep the time they had, and other automatic sections adjust while running.
function setRoles(saved) {
  const { old, times } = oldTimes(saved);
  const isMeeting = old.some(isSong);
  return {
    ...saved,
    parts: old.map((part) => ({
      ...part,
      seconds: times.get(part.id),
      ...(isMeeting ? meetingRoles(part) : {}),
      ...(part.auto && !part.transition && !isSong(part) ? { live: true } : {}),
      auto: part.auto && part.transition,
    })),
  };
}

// Version 2: sections instead of colors, transitions worked out from one
// setting, and one "keep counting" option for everything.
function splitGaps(saved, continueAtEnd) {
  if (!saved || !("gapSec" in saved)) return saved;
  const { gapSec, ...rest } = saved;
  return { ...rest, continueAtEnd, parts: withTransitions(saved.parts ?? [], { seconds: gapSec, auto: false }) };
}

// Before 3.2 the usual 1 minute transitions had a fixed time. Makes them
// automatic without changing any time, by noting what each part has now.
export function makeTransitionsAuto(saved) {
  const { old, times } = oldTimes(saved);
  return {
    ...saved,
    parts: old.map(({ live, manual, ...part }) =>
      part.auto || (part.transition && part.seconds === 60)
        ? { ...part, auto: true, seconds: times.get(part.id) }
        : part),
  };
}

// Version 1 presets. The old data is left untouched.
export function readLegacyPresets() {
  try {
    const presets = JSON.parse(localStorage.getItem("time-sequence-presets")) || [];
    return presets.map((preset, index) => ({
      name: preset.name || `Preset ${index + 1}`,
      parts: (preset.timers || []).map((timer) => ({ title: timer.label, seconds: timer.duration })),
    }));
  } catch {
    return [];
  }
}
