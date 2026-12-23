// Finds the meeting parts and times in plain text (from a PDF or pasted).
// Returns one entry per week: { name, parts }.

const INTRO = /(Palabras de introducción|Opening Comments)\s*\((\d+)\s*min/gi;
const CLOSING = /(Palabras de conclusión|Concluding Comments)\s*\((\d+)\s*min/i;
const PART = /(?:^|\n)\s*(\d{1,2})\.\s+([^()]{2,160}?)\s*\((\d{1,3})\s*min/g;
const SONG = /(?:Canción|Song)\s+\d+(?:\s+(?:y oración|and Prayer))?/gi;
// Headings are letter-spaced, so "21-27" can arrive as "2 1- 27".
const DAY = "\\d ?\\d?";
const WEEK = new RegExp(
  `${DAY}(?:\\s*DE\\s+[A-ZÁÉÍÓÚ]+)?\\s*(?:-|–|A)\\s*${DAY}\\s*DE\\s+[A-ZÁÉÍÓÚ]+` +
  `|[A-Z]{3,}\\s+${DAY}\\s*[-–]\\s*(?:[A-Z]{3,}\\s+)?${DAY}`, "g");
const MAESTROS = /SEAMOS|APPLY YOURSELF/;
const VIDA = /NUESTRA\s+VIDA|LIVING AS/;

const tidy = (text) => text.replace(/(\p{Ll})-\n(\p{Ll})/gu, "$1$2").replace(/\s+/g, " ").trim();
const clean = (text) => text.normalize("NFC").replace(/\r/g, "").replace(/[_\u00A0\u2002-\u200A]+/g, " ");

export function parseProgram(input) {
  const text = clean(input);
  const intros = [...text.matchAll(INTRO)];

  // A week begins at its date heading, a little before the opening words.
  const starts = intros.map((intro, i) => {
    const from = i ? intros[i - 1].index + 1 : 0;
    const heading = [...text.slice(from, intro.index).matchAll(WEEK)].at(-1);
    const song = [...text.slice(from, intro.index).matchAll(SONG)].at(-1);
    return from + (heading?.index ?? song?.index ?? intro.index - from);
  });

  return starts
    .map((start, i) => parseWeek(text.slice(start, starts[i + 1])))
    .filter((week) => week.parts.length > 2);
}

function parseWeek(text) {
  const intro = [...text.matchAll(INTRO)][0];
  const closing = CLOSING.exec(text);
  const songs = [...text.matchAll(SONG)];
  const vidaAt = text.search(VIDA);
  const maestrosAt = text.search(MAESTROS);

  const found = new Map();
  for (const match of text.matchAll(PART)) {
    const number = Number(match[1]);
    if (!found.has(number)) found.set(number, match);
  }
  const numbered = [...found.values()].sort((a, b) => a[1] - b[1]);

  const sectionOf = (match) => {
    if (vidaAt >= 0 && match.index > vidaAt) return "vida";
    if (Number(match[1]) <= 3) return "tesoros";
    return maestrosAt >= 0 ? "maestros" : "tesoros";
  };

  const parts = numbered.map((match) => ({
    title: `${match[1]}. ${tidy(match[2])}`,
    seconds: Number(match[3]) * 60,
    section: sectionOf(match),
  }));

  const middleSong = songs.find((song) => vidaAt >= 0 && song.index > vidaAt && song.index < (closing?.index ?? Infinity));
  const firstVida = parts.findIndex((part) => part.section === "vida");
  if (firstVida >= 0) {
    parts.splice(firstVida, 0, { title: tidy(middleSong?.[0] ?? "Canción"), auto: true, section: "vida" });
  }

  const openingSong = songs.find((song) => song.index < intro.index);
  const closingSong = closing && songs.find((song) => song.index > closing.index);
  parts.unshift(
    { title: tidy(openingSong?.[0] ?? "Canción y oración"), auto: true },
    { title: tidy(intro[1]), seconds: Number(intro[2]) * 60 },
  );
  if (closing) parts.push({ title: tidy(closing[1]), seconds: Number(closing[2]) * 60 });
  parts.push({ title: tidy(closingSong?.[0] ?? "Canción y oración"), auto: true });

  const week = tidy([...text.matchAll(WEEK)][0]?.[0] ?? "")
    .replace(/(\d) (?=\d)/g, "$1")
    .replace(/\s*[-–]\s*/g, "-")
    .toLowerCase();
  return { name: week, parts };
}
