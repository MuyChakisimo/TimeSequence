import test from "node:test";
import assert from "node:assert/strict";
import { EventBus } from "../js/core/event_bus.js";
import { TimerEngine } from "../js/engine/timer_engine.js";
import { buildReport, difference, reportTotals, describeReport, reportTimes } from "../js/data/report.js";
import { ReportStore } from "../js/data/report_store.js";
import { PdfWriter, textWidth, wrapText } from "../js/export/pdf_writer.js";
import { reportFileName, reportPdf } from "../js/export/report_pdf.js";
import es from "../js/core/strings/es.js";

const START = new Date(2026, 10, 5, 19, 0).getTime();
const talks = {
  name: "2-8 de noviembre",
  parts: [
    { id: "a", title: "A", seconds: 100, manual: true }, { id: "x", transition: true, seconds: 50 },
    { id: "b", title: "B", seconds: 200, manual: true }, { id: "s", title: "S", seconds: 600, live: true, manual: true },
  ],
};

function setup(sequence = talks, data = {}) {
  const clock = { now: START };
  const storage = {
    load: (key, fallback = null) => (key in data ? structuredClone(data[key]) : fallback),
    save: (key, value) => (data[key] = structuredClone(value)),
  };
  const ended = [];
  const open = () => {
    const bus = new EventBus();
    bus.on("run:ended", (event) => ended.push(event));
    return new TimerEngine({ bus, storage, now: () => clock.now });
  };
  const engine = open();
  if (sequence) engine.load(sequence);
  const wait = (seconds, on = engine) => { clock.now += seconds * 1000; on.tick(); };
  return { engine, wait, clock, ended, storage, open };
}
const times = (report) => report.rows.map((row) => [row.title, row.planned, row.used]);

test("the report has each part's length and the time it really took", () => {
  const { engine, wait, ended } = setup();
  engine.toggle(); wait(130); engine.next(); wait(50); wait(150); engine.next(); wait(500); engine.next();
  assert.equal(engine.snapshot().phase, "extra");
  wait(20); engine.stop();
  assert.equal(ended.length, 1);
  const report = buildReport(ended[0]);
  assert.deepEqual(times(report), [["A", 100, 130], ["B", 200, 150], ["S", 600, 500]]);
  assert.deepEqual(report.gaps, { count: 1, planned: 50, used: 50, reached: 50 });
  assert.deepEqual(reportTotals(report), { planned: 950, used: 830, difference: -120 });
  assert.equal(report.pausedSec, 0);
  assert.equal((report.endedAt - report.startedAt) / 1000, 830);
});

test("stop counts until the click, not until the answer", () => {
  const { engine, wait, ended } = setup();
  engine.toggle(); wait(130);
  const click = engine.bookmark();
  wait(40);
  engine.stop(click);
  assert.equal(ended.length, 1);
  assert.equal(ended[0].replaced, false);
  assert.deepEqual(times(buildReport(ended[0])), [["A", 100, 130], ["B", 200, null], ["S", 600, null]]);
  assert.equal(engine.snapshot().status, "done");
});

test("a part that began while the question was open does not count", () => {
  const { engine, wait, ended } = setup();
  engine.toggle(); wait(100); engine.next(); wait(45);
  const click = engine.bookmark();
  wait(10);
  assert.equal(engine.snapshot().segment.id, "b");
  engine.stop(click);
  const report = buildReport(ended[0]);
  assert.deepEqual([report.rows[1].used, report.gaps.used], [null, 45]);
});

test("answering no keeps everything running", () => {
  const { engine, wait, ended } = setup();
  engine.toggle(); wait(30); engine.bookmark(); wait(20);
  assert.deepEqual([ended.length, engine.snapshot().status, Math.round(engine.snapshot().leftMs / 1000)], [0, "running", 50]);
});

test("pauses are kept apart", () => {
  const { engine, wait, ended } = setup();
  engine.toggle(); wait(40); engine.toggle(); wait(25); engine.toggle(); wait(30); engine.stop();
  const report = buildReport(ended[0]);
  assert.deepEqual([report.rows[0].used, report.pausedSec], [70, 25]);
});

test("going back adds to the time of that part", () => {
  const { engine, wait, ended } = setup();
  engine.toggle(); wait(40); engine.next(); wait(1); engine.prev(); wait(60); engine.stop();
  const report = buildReport(ended[0]);
  assert.deepEqual([report.rows[0].used, report.gaps.used], [100, 1]);
});

test("a stop by accident can be resumed, and it stays one report", () => {
  const { engine, wait, ended, storage } = setup();
  const store = new ReportStore({ bus: new EventBus(), storage });
  engine.toggle(); wait(40); engine.stop(); store.save(buildReport(ended[0]));
  wait(20); engine.prev(); engine.toggle(); wait(60); engine.stop(); store.save(buildReport(ended[1]));
  assert.equal(store.all().length, 1);
  assert.deepEqual([store.all()[0].rows[0].used, store.all()[0].pausedSec], [100, 20]);
});

test("clearing or loading another sequence still leaves a report", () => {
  for (const next of [{}, { name: "Otra", parts: [{ title: "Z", seconds: 5 }] }]) {
    const { engine, wait, ended } = setup();
    engine.toggle(); wait(90); engine.load(next);
    assert.deepEqual([ended.length, ended[0].replaced, ended[0].sequence.name], [1, true, "2-8 de noviembre"]);
    assert.equal(buildReport(ended[0]).rows[0].used, 90);
    engine.load({});
    assert.equal(ended.length, 1);
  }
});

test("a meeting left running until another day gets a sensible report", () => {
  const { engine, wait, ended, clock, open } = setup();
  engine.toggle(); wait(130); engine.next(); wait(50); wait(20);
  clock.now += 7 * 24 * 3600 * 1000;
  open().start();
  assert.equal(ended.length, 1);
  assert.deepEqual(times(buildReport(ended[0])), [["A", 100, 130], ["B", 200, 200], ["S", 600, null]]);
});

test("a reload in the middle loses no time", () => {
  const { engine, wait, ended, clock, open } = setup();
  engine.toggle(); wait(60); clock.now += 30_000;
  const again = open(); again.start(); wait(5, again); again.stop();
  assert.equal(buildReport(ended[0]).rows[0].used, 95);
});

test("the store keeps the last 30, newest first", () => {
  const { storage } = setup();
  const store = new ReportStore({ bus: new EventBus(), storage });
  for (let i = 1; i <= 35; i++) store.save({ id: String(i) });
  assert.deepEqual([store.all().length, store.all()[0].id, new ReportStore({ bus: new EventBus(), storage }).all().length], [30, "35", 30]);
  store.remove("35");
  assert.equal(store.all()[0].id, "34");
});

/* ---------- the PDF ---------- */

const t = (key) => es[key] ?? key;
const sample = (rows) => ({ id: "1", name: "2-8 de noviembre", startedAt: START, endedAt: START + 6300_000, pausedSec: 45, rows, gaps: { count: 6, planned: 360, used: 340 } });
const latin = (bytes) => Buffer.from(bytes).toString("latin1");

test("the PDF is well formed and has every title and time", () => {
  const bytes = reportPdf(sample([{ title: "8. Estudio bíblico (congregación)", planned: 1800, used: 1925 }, { title: "Oración", planned: 180, used: null }]), { t, locale: "es" });
  const file = latin(bytes);
  assert.ok(file.startsWith("%PDF-1.4") && file.trimEnd().endsWith("%%EOF"));
  const xref = Number(/startxref\n(\d+)/.exec(file)[1]);
  assert.equal(file.slice(xref, xref + 4), "xref");
  file.slice(xref).match(/^\d{10} 00000 n/gm).forEach((line, i) => assert.ok(file.startsWith(`${i + 1} 0 obj`, Number(line.slice(0, 10)))));
  for (const text of ["2-8 de noviembre", "Jueves, 5 de noviembre de 2026", "8. Estudio bíblico \\(congregación\\)", "30:00", "32:05", "+2:05", "\x960:20", "\x97", "+1:45", "Transiciones \\(6\\)", "En pausa: 0:45"]) assert.ok(file.includes(`(${text})`), text);
});

test("parts and transitions never reached do not count as time saved", () => {
  const { engine, wait, ended } = setup();
  engine.toggle(); wait(130); engine.stop();
  const report = buildReport(ended[0]);
  assert.deepEqual([report.rows.map(difference), difference(report.gaps), reportTotals(report).difference], [[30, null, null], 0, 30]);
});

test("each transition that counts up has its own row, in its place, with the time it took", () => {
  const { engine, wait, ended } = setup({ ...talks, parts: talks.parts.map((part) => (part.transition ? { ...part, manual: true } : part)) });
  engine.toggle(); wait(100); engine.next(); wait(72); engine.next(); wait(200); engine.stop();
  const report = buildReport(ended[0]);
  assert.deepEqual(report.rows.map((row) => [row.title, row.used, Boolean(row.gap)]), [["A", 100, false], ["", 72, true], ["B", 200, false], ["S", null, false]]);
  assert.deepEqual([report.gaps, reportTotals(report).used, reportTotals(report).difference], [null, 372, 0]);
  const file = latin(reportPdf(report, { t, locale: "es" }));
  for (const text of ["Transición", "1:12"]) assert.ok(file.includes(`(${text})`), text);
  assert.ok(!file.includes("(+0:22)"));
});

test("a transition is only compared with a time that was assigned to it", () => {
  const { engine, wait, ended } = setup({ name: "Rutina", parts: [
    { title: "A", seconds: 100 }, { transition: true, seconds: 30, auto: true },
    { title: "B", seconds: 100 }, { transition: true, seconds: 40 },
    { title: "C", seconds: 100 }, { title: "Canción", transition: true, seconds: 280, manual: true },
    { title: "Agua", transition: true, seconds: 20 }, { title: "D", seconds: 100 },
  ] });
  engine.toggle(); wait(100); wait(10); engine.next(); wait(100); wait(25); engine.next(); wait(100); wait(200); engine.next();
  wait(20); wait(50); engine.stop();
  const lines = describeReport(buildReport(ended[0]), { t: (key) => key, locale: "en" }).lines;
  assert.deepEqual(lines.map((line) => [line.title, ...reportTimes(line)]), [
    ["A", "1:40", "1:40", "0:00"], ["B", "1:40", "1:40", "0:00"], ["transition", "0:40", "0:25", "–0:15"],
    ["C", "1:40", "1:40", "0:00"], ["Canción", "", "3:20", ""], ["Agua", "0:20", "0:20", "0:00"], ["D", "1:40", "0:50", "–0:50"],
    ["transitions (1)", "", "0:10", ""], ["total", "7:40", "10:05", "–1:05"],
  ]);
});

test("with a max time, that is the assigned total", () => {
  const totalLine = (limitSec, lastPart) => {
    const { engine, wait, ended } = setup({ name: "Rutina", limitSec, parts: [
      { title: "A", seconds: 100, manual: true }, { title: "Canción", transition: true, seconds: 280, manual: true }, { title: "B", seconds: 100, manual: true },
    ] });
    engine.toggle(); wait(100); engine.next(); wait(200); engine.next(); wait(lastPart); engine.stop();
    const report = buildReport(ended[0]);
    assert.ok(!limitSec || latin(reportPdf(report, { t, locale: "es" })).includes("(10:00)"));
    return reportTimes(describeReport(report, { t: (key) => key, locale: "en" }).lines.at(-1));
  };
  assert.deepEqual(totalLine(600, 100), ["10:00", "6:40", "–3:20"]);
  assert.deepEqual(totalLine(600, 330), ["10:00", "10:30", "+0:30"]);
  assert.deepEqual(totalLine(0, 100), ["3:20", "6:40", "0:00"]);
});

test("a long program continues on another page", () => {
  const file = latin(reportPdf(sample(Array.from({ length: 60 }, (_, i) => ({ title: `Parte ${i + 1}`, planned: 60, used: 61 }))), { t, locale: "es" }));
  assert.match(file, /\/Count [23] /);
  assert.ok(file.includes("(Parte 60)"));
});

test("long titles wrap inside their column", () => {
  const text = "Ayudemos a otros a beneficiarse de la Biblia ".repeat(4) + "x".repeat(200);
  const lines = wrapText(text, 11, 300);
  assert.ok(lines.length > 3 && lines.every((line) => textWidth(line, 11) <= 300));
  assert.equal(lines.join("").replace(/\s/g, ""), text.replace(/\s/g, ""));
});

test("characters without a place in the PDF do not break it", () => {
  const pdf = new PdfWriter();
  pdf.text("“Hola” — ñ ş 😀 \\ (a)", 10, 10);
  assert.ok(latin(pdf.build()).includes("(\x93Hola\x94 \x97 ñ s ? \\\\ \\(a\\))"));
});

test("the file name has the title and the date", () => {
  assert.equal(reportFileName(sample([]), { t }), "2-8 de noviembre - 2026-11-05.pdf");
  assert.equal(reportFileName({ ...sample([]), name: 'a/b: "c"?' }, { t }), "a b c - 2026-11-05.pdf");
});

test("the screen and the PDF get the same lines, with the total last", () => {
  const report = { name: "", startedAt: Date.UTC(2026, 10, 5, 20), endedAt: Date.UTC(2026, 10, 5, 21), pausedSec: 0, gaps: null,
    rows: [{ title: "A", planned: 60, used: 75 }, { title: "", planned: 60, used: 40, gap: true }, { title: "Song", planned: 280, used: null, gap: true }] };
  const { name, lines, paused } = describeReport(report, { t: (key) => key, locale: "en" });
  assert.deepEqual([name, paused], ["untitled", ""]);
  assert.deepEqual(lines.map((line) => [line.kind, line.title, line.used, line.change]),
    [["part", "A", 75, 15], ["gap", "transition", 40, null], ["part", "Song", null, null], ["total", "total", 115, 15]]);
});
