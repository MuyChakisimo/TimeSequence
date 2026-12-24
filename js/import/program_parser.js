// Finds the meeting parts and times in plain text (from a PDF or pasted).
// Returns one entry per week: { name, parts }.
//
// Inside a PDF page the text can come in any order (often the heading of a week
// comes after its parts), but a page never holds two weeks. So weeks are told
// apart by page first, and by position only in text without pages.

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
  const weeks = [];
  for (const page of clean(input).split("\f")) {
    const found = splitWeeks(page);
    if (found.length) weeks.push(...found);
    // The second page of a week. Once it has its conclusion, the rest is other material.
    else if (weeks.length && !CLOSING.test(weeks.at(-1))) weeks.push(`${weeks.pop()}\n${page}`);
  }
  return weeks.map(parseWeek).filter((week) => week.parts.length > 4);
}

// The weeks in one page, or in pasted text: each begins at its date heading, a
// little before the opening words.
function splitWeeks(text) {
  const intros = [...text.matchAll(INTRO)];
  if (intros.length < 2) return intros.length ? [text] : [];
  const starts = intros.map((intro, i) => {
    const from = i ? intros[i - 1].index + 1 : 0;
    const before = text.slice(from, intro.index);
    return from + (findHeading(before)?.index ?? [...before.matchAll(SONG)].at(-1)?.index ?? before.length);
  });
  return starts.map((start, i) => text.slice(start, starts[i + 1]));
}

// The last line with a date. The Bible reading after it can look like one too
// ("LAMENTACIONES 3-5"), so the first match of that line is the right one.
function findHeading(text) {
  const matches = [...text.matchAll(WEEK)];
  const last = matches.at(-1);
  return last && matches.find((match) => !text.slice(match.index, last.index).includes("\n"));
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

  const openingSong = songs.filter((song) => song.index < intro.index).at(-1);
  const middleSong = songs.find((song) => song !== openingSong && vidaAt >= 0 && song.index > vidaAt && song.index < (closing?.index ?? Infinity));
  const firstVida = parts.findIndex((part) => part.section === "vida");
  if (firstVida >= 0) {
    parts.splice(firstVida, 0, { title: tidy(middleSong?.[0] ?? "Canción"), auto: true, section: "vida" });
  }

  const closingSong = closing && songs.find((song) => song.index > closing.index);
  parts.unshift(
    { title: tidy(openingSong?.[0] ?? "Canción y oración"), auto: true },
    { title: tidy(intro[1]), seconds: Number(intro[2]) * 60 },
  );
  if (closing) parts.push({ title: tidy(closing[1]), seconds: Number(closing[2]) * 60 });
  parts.push({ title: tidy(closingSong?.[0] ?? "Canción y oración"), auto: true });

  const week = tidy((findHeading(text.slice(0, intro.index)) ?? findHeading(text))?.[0] ?? "")
    .replace(/(\d) (?=\d)/g, "$1")
    .replace(/\s*[-–]\s*/g, "-")
    .toLowerCase();
  return { name: week, parts };
}
