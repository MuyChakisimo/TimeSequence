import test from "node:test";
import assert from "node:assert/strict";
import { parseProgram } from "../js/import/program_parser.js";

const week = (days, song) => `${days} DE DICIEMBRE | EZEQUIEL 7, 8
Canción ${song} y oración | Palabras de introducción (1 min.)
TESOROS
DE LA BIBLIA
1. Un título de prueba
(10 mins.)
Texto (Eze 7:3; párrs. 13-15).
2. Busquemos perlas escondidas (10 mins.)
3. Lectura de la Biblia (4 mins.)
SEAMOS
MEJORES MAESTROS
4. Empecemos conversaciones (3 mins.)
NUESTRA
VIDA CRISTIANA
Canción 139
5. Necesidades (15 mins.) Análisis.
6. Estudio bíblico de la congregación (30 mins.)
Palabras de conclusión (3 mins.) | Canción 154 y oración
`;

test("reads parts, times, sections and songs", () => {
  const [found] = parseProgram(week("2 1- 27", 128));
  assert.equal(found.name, "21-27 de diciembre");
  assert.deepEqual(found.parts.map((p) => [p.title, p.song ? "auto" : p.seconds / 60, p.section ?? "none"]), [
    ["Canción 128 y oración", "auto", "none"],
    ["Palabras de introducción", 1, "none"],
    ["1. Un título de prueba", 10, "tesoros"],
    ["2. Busquemos perlas escondidas", 10, "tesoros"],
    ["3. Lectura de la Biblia", 4, "tesoros"],
    ["4. Empecemos conversaciones", 3, "maestros"],
    ["Canción 139", "auto", "vida"],
    ["5. Necesidades", 15, "vida"],
    ["6. Estudio bíblico de la congregación", 30, "vida"],
    ["Palabras de conclusión", 3, "none"],
    ["Canción 154 y oración", "auto", "none"],
  ]);
});

test("separates several weeks", () => {
  const found = parseProgram(week("14-20", 10) + week("21-27", 128));
  assert.deepEqual(found.map((w) => [w.name, w.parts[0].title, w.parts.length]), [
    ["14-20 de diciembre", "Canción 10 y oración", 11],
    ["21-27 de diciembre", "Canción 128 y oración", 11],
  ]);
});

test("unrelated text gives nothing", () => assert.deepEqual(parseProgram("hola 1. algo (3 min.)"), []));

// The full workbook: text in any order inside a page, a week on one or two pages
const heading = (days, book, song) => `${days} DE NOVIEMBRE | ${book}\nCanción ${song} y oración | Palabras de introducción (1 min.)\n`;
const closing = (song) => `Palabras de conclusión (3 mins.) | Canción ${song} y oración\n`;
const first = (title) => `TESOROS\nDE LA BIBLIA\n1. ${title} (10 mins.)\n2. Perlas (10 mins.)\n3. Lectura (4 mins.)\nSEAMOS\nMEJORES MAESTROS\n4. Discurso (5 mins.)\n`;
const second = (song) => `NUESTRA\nVIDA CRISTIANA\nCanción ${song}\n5. Necesidades (15 mins.)\n6. Estudio (30 mins.)\n`;

test("reads a whole workbook, page by page", () => {
  const found = parseProgram([
    "Guía de actividades",
    first("Uno") + second(44) + heading("2- 8", "JEREMÍAS 49, 50", 1) + closing(33),
    first("Dos") + second(10) + heading("9 -15", "JEREMÍAS 51 , 52", 98) + closing(150),
    heading("23 - 29", "LAMENTACIONES 3 - 5", 158) + first("Tres"),
    second(109) + closing(74),
    "9-15 DE NOVIEMBRE\n7. Otra cosa (15 mins.)\n",
  ].join("\f"));
  assert.deepEqual(found.map((week) => [week.name, ...week.parts.filter((p) => p.song).map((p) => p.title), week.parts[2].title, week.parts.length]), [
    ["2-8 de noviembre", "Canción 1 y oración", "Canción 44", "Canción 33 y oración", "1. Uno", 11],
    ["9-15 de noviembre", "Canción 98 y oración", "Canción 10", "Canción 150 y oración", "1. Dos", 11],
    ["23-29 de noviembre", "Canción 158 y oración", "Canción 109", "Canción 74 y oración", "1. Tres", 11],
  ]);
});
