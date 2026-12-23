import { createId } from "../core/id.js";

// Shape shared by templates and by the sequence on screen.
export const SECTIONS = ["none", "tesoros", "maestros", "vida"];

export function createPart({ id, title = "", seconds = 0, section = "none", auto = false } = {}) {
  return {
    id: id || createId(),
    title: String(title).trim(),
    seconds: Math.max(0, Math.round(Number(seconds) || 0)),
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
