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
  assert.deepEqual(found.parts.map((p) => [p.title, p.auto ? "auto" : p.seconds / 60, p.section ?? "none"]), [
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
