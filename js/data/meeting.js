import { createPart } from "../engine/sequence.js";

const MIN = 60;
const SONG = 4 * MIN + 40;
export const MEETING_LIMIT = 105 * MIN;
const SECTION_COLORS = { none: "gray", tesoros: "teal", maestros: "gold", vida: "red" };

// Puts a transition between two assignments in a row. Songs, the introduction
// and the conclusion are not assignments.
export function withTransitions(parts, { seconds = 1 * MIN, auto = true } = {}) {
  const usesSections = parts.some((part) => (part.section ?? "none") !== "none");
  const isAssignment = (part) =>
    part && !part.auto && !part.transition && (!usesSections || (part.section ?? "none") !== "none");

  return parts.flatMap((part, i) => {
    const item = { ...part, color: part.color ?? SECTION_COLORS[part.section ?? "none"] };
    if (!(seconds > 0) || !isAssignment(part) || !isAssignment(parts[i + 1])) return [item];
    return [item, createPart({ id: part.id && `gap:${part.id}`, transition: true, seconds, auto })];
  });
}

export const createMeetingPreset = () => ({
  id: "meeting",
  name: "Reunión de entre semana",
  limitSec: MEETING_LIMIT,
  parts: withTransitions([
    { title: "Canción y oración", seconds: SONG, auto: true },
    { title: "Palabras de introducción", seconds: 1 * MIN },
    { title: "1. Discurso", seconds: 10 * MIN, section: "tesoros" },
    { title: "2. Busquemos perlas escondidas", seconds: 10 * MIN, section: "tesoros" },
    { title: "3. Lectura de la Biblia", seconds: 4 * MIN, section: "tesoros" },
    { title: "4. Empecemos conversaciones", seconds: 3 * MIN, section: "maestros" },
    { title: "5. Hagamos revisitas", seconds: 4 * MIN, section: "maestros" },
    { title: "6. Hagamos discípulos", seconds: 5 * MIN, section: "maestros" },
    { title: "Canción", seconds: SONG, auto: true, section: "vida" },
    { title: "7. Nuestra vida cristiana", seconds: 15 * MIN, section: "vida" },
    { title: "8. Estudio bíblico de la congregación", seconds: 30 * MIN, section: "vida" },
    { title: "Palabras de conclusión", seconds: 3 * MIN },
    { title: "Canción y oración", seconds: SONG, auto: true },
  ]),
});
