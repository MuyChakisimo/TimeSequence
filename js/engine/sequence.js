import { createId } from "../core/id.js";

// Shape shared by templates and by the sequence on screen.
export const SECTIONS = ["none", "tesoros", "maestros", "vida"];

const toSeconds = (value) => Math.max(0, Math.round(Number(value) || 0));

export function createPart({ id, title = "", seconds = 0, section = "none", auto = false, transition = false } = {}) {
  // A transition the user placed by hand: just a time, no title or section.
  if (transition) {
    return { id: id || createId(), title: "", seconds: toSeconds(seconds), section: "none", auto: false, transition: true };
  }
  return {
    id: id || createId(),
    title: String(title).trim(),
    seconds: toSeconds(seconds),
    section: SECTIONS.includes(section) ? section : "none",
    auto: Boolean(auto),
  };
}

export function createSequence({ name = "", limitSec = 0, gapSec = 0, startTime = "", parts = [] } = {}) {
  return {
    name: String(name).trim(),
    limitSec: Math.max(0, Math.round(Number(limitSec) || 0)),
    gapSec: Math.max(0, Math.round(Number(gapSec) || 0)),
    startTime: startTime || "",
    parts: parts.map(createPart),
  };
}
