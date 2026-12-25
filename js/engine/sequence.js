import { createId } from "../core/id.js";

// Shape shared by saved presets and by the sequence on screen.
//
// A part is either a section (title, color) or a transition between sections.
// Transitions: `auto` ones share the time left over in the sequence; the others are locked.
// Sections: `live` ones gain or lose time while the sequence runs, so it ends on time;
//           `manual` ones count up at zero until someone presses Next. Never both.
export const COLORS = ["gray", "teal", "gold", "red", "blue", "green", "purple", "pink"];

const toSeconds = (value) => Math.max(0, Math.round(Number(value) || 0));

export function createPart({ id, title = "", seconds = 0, color = "gray", auto = false, transition = false, live = false, manual = false } = {}) {
  return {
    id: id || createId(),
    title: transition ? "" : String(title).trim(),
    seconds: toSeconds(seconds),
    color: !transition && COLORS.includes(color) ? color : "gray",
    auto: Boolean(transition && auto),
    transition: Boolean(transition),
    live: Boolean(!transition && live),
    manual: Boolean(!transition && manual && !live),
  };
}

export function createSequence({ name = "", limitSec = 0, startTime = "", continueAtEnd = false, sourceId = "", parts = [] } = {}) {
  return {
    name: String(name).trim(),
    limitSec: toSeconds(limitSec),
    startTime: startTime || "",
    continueAtEnd: Boolean(continueAtEnd),
    sourceId, // the preset this was loaded from
    parts: parts.map(createPart),
  };
}
