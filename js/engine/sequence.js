import { createId } from "../core/id.js";

// Shape shared by saved presets and by the sequence on screen.
//
// A part is either a section (title, color) or a transition between sections.
// `auto` parts have no time of their own: they share whatever is left over.
export const COLORS = ["gray", "teal", "gold", "red", "blue", "green", "purple", "pink"];

const toSeconds = (value) => Math.max(0, Math.round(Number(value) || 0));

export function createPart({ id, title = "", seconds = 0, color = "gray", auto = false, transition = false } = {}) {
  return {
    id: id || createId(),
    title: transition ? "" : String(title).trim(),
    seconds: toSeconds(seconds),
    color: !transition && COLORS.includes(color) ? color : "gray",
    auto: Boolean(auto),
    transition: Boolean(transition),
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
