import { buildPlan } from "../engine/planner.js";
import { createSequence } from "../engine/sequence.js";
import { withTransitions } from "./meeting.js";

// Brings sequences saved by older versions up to date.

// Version 2: sections instead of colors, transitions worked out from one
// setting, and one "keep counting" option for everything.
export function upgradeSequence(saved, continueAtEnd = false) {
  if (!saved || !("gapSec" in saved)) return saved;
  const { gapSec, ...rest } = saved;
  return { ...rest, continueAtEnd, parts: withTransitions(saved.parts ?? [], { seconds: gapSec, auto: false }) };
}

// Before 3.2 the usual 1 minute transitions had a fixed time. Makes them
// automatic without changing any time, by noting what each part has now.
export function makeTransitionsAuto(saved) {
  const { parts, limitSec } = createSequence(saved);
  const { times } = buildPlan({ parts, limitSec });
  return {
    ...saved,
    parts: parts.map((part) =>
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
