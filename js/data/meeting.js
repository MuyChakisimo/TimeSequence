import { createPart } from "../engine/sequence.js";

const MIN = 60;
const SONG = 4 * MIN + 40;
export const MEETING_LIMIT = 105 * MIN;
const SECTION_COLORS = { none: "gray", tesoros: "teal", maestros: "gold", vida: "red" };

// Puts a transition between two assignments in a row. Songs, the introduction
// and the conclusion are not assignments.
export function withTransitions(parts, { seconds = 1 * MIN, auto = true, manual = false } = {}) {
  const usesSections = parts.some((part) => (part.section ?? "none") !== "none");
  const isAssignment = (part) =>
    part && !part.auto && !part.song && !part.transition && (!usesSections || (part.section ?? "none") !== "none");

  return parts.flatMap((part, i) => {
    const item = { ...part, color: part.color ?? SECTION_COLORS[part.section ?? "none"] };
    if (!(seconds > 0) || !isAssignment(part) || !isAssignment(parts[i + 1])) return [item];
    return [item, createPart({ id: part.id && `gap:${part.id}`, transition: true, seconds, auto, manual })];
  });
}

const STUDY = /estudio bíblico de la congregación|congregation bible study/i;
const SONG_TITLE = /canci[oó]n|\bsong\b/i;
export const isSong = (part) => !part.transition && SONG_TITLE.test(part.title ?? "") && !/^\d/.test(part.title);

// Songs move on by themselves. Everyone else gets to finish, and the
// congregation study makes up for the time gained or lost.
export const meetingRoles = (part) =>
  part.transition || isSong(part) ? { live: false, manual: false } : { live: STUDY.test(part.title), manual: !STUDY.test(part.title) };

// An imported program: everything waits for Next, and what has no time of its own
// (songs and transitions) counts up. The last assignment makes up for the difference.
export function buildProgram(parts) {
  const last = parts.filter((part) => !part.song && (part.section ?? "none") !== "none").at(-1);
  const roles = (part) => (part === last ? { live: true } : { manual: true, up: Boolean(part.song) });
  return withTransitions(parts.map((part) => ({ ...part, seconds: part.song ? SONG : part.seconds, ...roles(part) })), { manual: true });
}

// The sample meeting, ready to use: { title, seconds, section } or { title, song: true }
export const buildMeeting = (parts) =>
  withTransitions(parts.map((part) => ({ ...part, seconds: part.song ? SONG : part.seconds, ...meetingRoles(part) })));

export const createMeetingPreset = () => ({
  id: "meeting",
  name: "Reunión de entre semana",
  limitSec: MEETING_LIMIT,
  parts: buildMeeting([
    { title: "Canción y oración", song: true },
    { title: "Palabras de introducción", seconds: 1 * MIN },
    { title: "1. Discurso", seconds: 10 * MIN, section: "tesoros" },
    { title: "2. Busquemos perlas escondidas", seconds: 10 * MIN, section: "tesoros" },
    { title: "3. Lectura de la Biblia", seconds: 4 * MIN, section: "tesoros" },
    { title: "4. Empecemos conversaciones", seconds: 3 * MIN, section: "maestros" },
    { title: "5. Hagamos revisitas", seconds: 4 * MIN, section: "maestros" },
    { title: "6. Hagamos discípulos", seconds: 5 * MIN, section: "maestros" },
    { title: "Canción", song: true, section: "vida" },
    { title: "7. Nuestra vida cristiana", seconds: 15 * MIN, section: "vida" },
    { title: "8. Estudio bíblico de la congregación", seconds: 30 * MIN, section: "vida" },
    { title: "Palabras de conclusión", seconds: 3 * MIN },
    { title: "Canción y oración", song: true },
  ]),
});
