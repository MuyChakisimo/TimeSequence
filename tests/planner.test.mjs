import test from "node:test";
import assert from "node:assert/strict";
import { autoFill, buildPlan, shareLive } from "../js/engine/planner.js";
import { createSequence } from "../js/engine/sequence.js";
import { buildMeeting, buildProgram, createMeetingPreset, isSong, MEETING_LIMIT } from "../js/data/meeting.js";
import { makeTransitionsAuto, upgradeSequence } from "../js/data/migrate.js";

const automatic = () => createSequence(createMeetingPreset());
const meeting = () => { // as saved before 3.2: automatic songs, transitions fixed at 1 minute
  const sequence = automatic();
  sequence.parts = sequence.parts.map(({ live, manual, ...part }) => ({ ...part, auto: isSong(part) }));
  return sequence;
};
const autos = (plan) => plan.segments.filter((s) => s.auto).map((s) => s.seconds);
const gaps = (plan) => plan.segments.filter((s) => s.kind === "gap").map((s) => s.seconds);
const three = (limitSec) => createSequence({ limitSec, parts: [{ id: "a", seconds: 100 }, { id: "b", seconds: 100 }, { id: "c", seconds: 100 }] });

test("the meeting fills exactly 1 h 45 min", () => {
  const plan = buildPlan(meeting());
  assert.equal(plan.total, 105 * 60);
  assert.deepEqual(gaps(plan), [60, 60, 60, 60, 60, 60]);
  assert.deepEqual(autos(plan), [280, 280, 280]);
});

test("rounding never loses a second", () => {
  const sequence = meeting();
  sequence.parts[1].seconds += 1;
  const plan = buildPlan(sequence);
  assert.equal(plan.total, 105 * 60);
  assert.deepEqual(autos(plan), [280, 280, 279]);
});

test("too many minutes keeps songs at the minimum and reports the excess", () => {
  const sequence = meeting();
  sequence.parts[2].seconds += 20 * 60;
  const plan = buildPlan(sequence);
  assert.deepEqual(autos(plan), Array(3).fill(120));
  assert.equal(plan.overBy, 12 * 60);
});

test("segments that already started keep their length", () => {
  const sequence = meeting();
  sequence.parts[2].seconds += 4 * 60;
  const plan = buildPlan(sequence, { [sequence.parts[0].id]: 280 });
  assert.deepEqual(autos(plan), [280, 160, 160]);
  assert.equal(plan.total, 105 * 60);
});

test("auto-fill spreads the time left evenly between sections", () => {
  const sequence = three(401);
  assert.equal(buildPlan(sequence).unused, 101);
  sequence.parts = autoFill(sequence.parts);
  const plan = buildPlan(sequence);
  assert.deepEqual(gaps(plan), [51, 50]);
  assert.equal(plan.total, 401);
});

test("setting one transition by hand recalculates the others", () => {
  const sequence = three(400);
  sequence.parts = autoFill([...sequence.parts, { id: "d", seconds: 40, color: "gray", transition: false }]);
  assert.deepEqual(gaps(buildPlan(sequence)), [20, 20, 20]);
  Object.assign(sequence.parts[1], { auto: false, seconds: 30 });
  const plan = buildPlan(sequence);
  assert.deepEqual(gaps(plan), [30, 15, 15]);
  assert.equal(plan.total, 400);
});

test("auto-fill keeps transitions set by hand when others can take the time", () => {
  const parts = createSequence({ parts: [{ seconds: 1 }, { transition: true, seconds: 9 }, { seconds: 1 }, { seconds: 1 }] }).parts;
  assert.deepEqual(autoFill(parts).filter((p) => p.transition).map((p) => p.auto), [false, true]);
  assert.deepEqual(autoFill(parts.slice(0, 3)).filter((p) => p.transition).map((p) => p.auto), [true]);
});

test("automatic transitions vanish when there is no time left", () => {
  const sequence = three(250);
  sequence.parts = autoFill(sequence.parts);
  const plan = buildPlan(sequence);
  assert.equal(plan.segments.length, 3);
  assert.equal(plan.overBy, 50);
});

test("no max time means no warning", () => assert.equal(buildPlan(three(0)).overBy, 0));

test("in the meeting, songs get 4:40 and transitions 1:00", () => {
  const plan = buildPlan(automatic());
  assert.equal(plan.total, 105 * 60);
  assert.deepEqual(gaps(plan), Array(6).fill(60));
  assert.deepEqual(plan.segments.filter(isSong).map((s) => s.seconds), [280, 280, 280]);
});

test("a longer or shorter part is absorbed by every open transition", () => {
  for (const change of [3 * 60, -5 * 60]) {
    const sequence = automatic();
    const part = sequence.parts.find((p) => p.title.startsWith("2."));
    const before = buildPlan(sequence);
    part.seconds += change;
    const plan = buildPlan(sequence);
    assert.equal(plan.total, 105 * 60);
    for (const auto of sequence.parts.filter((p) => p.auto)) {
      assert.equal(Math.sign(plan.times.get(auto.id) - before.times.get(auto.id)), -Math.sign(change));
    }
  }
});

test("live and manual change nothing before the sequence runs", () => {
  const sequence = automatic();
  const before = [...buildPlan(sequence).times];
  sequence.parts.forEach((part) => Object.assign(part, part.transition ? {} : { live: true, manual: true }));
  assert.deepEqual([...buildPlan(sequence).times], before);
});

test("a locked transition keeps its time when others change", () => {
  const sequence = automatic();
  const [first] = sequence.parts.filter((p) => p.transition);
  Object.assign(first, { auto: false, seconds: 60 });
  sequence.parts.find((p) => p.title.startsWith("2.")).seconds += 120;
  const plan = buildPlan(sequence);
  assert.equal(gaps(plan)[0], 60);
  assert.deepEqual(gaps(plan).slice(1), Array(5).fill(36));
  assert.equal(plan.total, 105 * 60);
});

test("live time is shared in proportion, never over their own, down to nothing", () => {
  const parts = [{ id: "a", seconds: 600 }, { id: "b", seconds: 1200 }];
  assert.deepEqual(shareLive(parts, 1500), { a: 500, b: 1000 });
  assert.deepEqual(shareLive(parts, 1860), { a: 600, b: 1200 });
  assert.deepEqual(shareLive(parts, 100), { a: 34, b: 66 });
  assert.deepEqual(shareLive([], 100), {});
});

test("a part is never auto and manual at once, also in saved sequences", () => {
  const { parts } = createSequence({ parts: [{ title: "A", seconds: 60, live: true, manual: true }, { title: "B", seconds: 60, manual: true }] });
  assert.deepEqual(parts.map((p) => [p.live, p.manual]), [[true, false], [false, true]]);
});

test("the meeting has the right toggles", () => {
  const parts = automatic().parts;
  const named = (key) => parts.filter((p) => p[key]).map((p) => p.title);
  assert.deepEqual(named("live"), ["8. Estudio bíblico de la congregación"]);
  assert.equal(named("manual").length, 9);
  assert.ok(parts.every((p) => !(p.live && p.manual)));
  assert.ok(!named("manual").some((title) => title.startsWith("Canción")));
});

test("sequences saved by 3.2 keep every time and get the new toggles", () => {
  const strip = (part) => { const { live, manual, ...rest } = part; return { ...rest, auto: part.transition || isSong(part) }; };
  const old = { ...automatic(), parts: automatic().parts.map(strip) };
  const plan = buildPlan({ ...old });
  const now = createSequence(upgradeSequence(old));
  assert.deepEqual([...buildPlan(now).times.values()], [...plan.times.values()]);
  assert.deepEqual(now.parts.map((p) => [p.live, p.manual]), automatic().parts.map((p) => [p.live, p.manual]));
  const again = upgradeSequence(now);
  assert.equal(again, now);
});

test("in other sequences, automatic sections become live and nothing waits", () => {
  const now = createSequence(upgradeSequence({ limitSec: 1000, parts: [{ id: "a", title: "A", seconds: 100 }, { id: "b", title: "B", auto: true }] }));
  assert.deepEqual(now.parts.map((p) => [p.seconds, p.live, p.manual, p.auto]), [[100, false, false, false], [900, true, false, false]]);
});

test("older presets get automatic transitions with the same times", () => {
  const old = meeting();
  old.parts[4].seconds += 77;
  const middle = makeTransitionsAuto(old);
  assert.deepEqual([...buildPlan(middle).times], [...buildPlan(old).times]);
  const now = createSequence(upgradeSequence(old, { transitionsAreAuto: false }));
  assert.deepEqual([...buildPlan(now).times], [...buildPlan(old).times]);
  assert.ok(now.parts.every((part) => !part.transition || part.auto));
});

test("an imported week fills the meeting with about a minute between parts", () => {
  const parts = buildMeeting([
    { title: "Canción 1", song: true }, { title: "I", seconds: 60 }, { title: "1", seconds: 600, section: "tesoros" },
    { title: "2", seconds: 600, section: "tesoros" }, { title: "3", seconds: 240, section: "tesoros" },
    { title: "4", seconds: 720, section: "maestros" }, { title: "Canción 2", song: true, section: "vida" },
    { title: "5", seconds: 900, section: "vida" }, { title: "6", seconds: 1800, section: "vida" },
    { title: "C", seconds: 180 }, { title: "Canción 3", song: true },
  ]);
  const plan = buildPlan(createSequence({ limitSec: MEETING_LIMIT, parts }));
  assert.equal(plan.total, MEETING_LIMIT);
  assert.ok(gaps(plan).every((s) => s >= 45 && s <= 90), String(gaps(plan)));
});

test("an imported program: songs and transitions count up, the last assignment adjusts, the rest wait", () => {
  const { parts } = createSequence({ parts: buildProgram([
    { title: "Canción 1", song: true }, { title: "Intro", seconds: 60 }, { title: "1", seconds: 600, section: "tesoros" },
    { title: "2", seconds: 600, section: "tesoros" }, { title: "Canción 2", song: true, section: "vida" },
    { title: "3", seconds: 900, section: "vida" }, { title: "4", seconds: 1800, section: "vida" },
    { title: "Fin", seconds: 180 }, { title: "Canción 3", song: true },
  ]) });
  const kind = (part) => (part.live ? "auto" : part.up && part.transition ? "up" : part.manual ? "manual" : "moves on");
  assert.deepEqual(parts.map((part) => [part.title || "~", kind(part)].join(" ")), [
    "Canción 1 up", "Intro manual", "1 manual", "~ up", "2 manual", "Canción 2 up", "3 manual", "~ up", "4 auto", "Fin manual", "Canción 3 up",
  ]);
});

test("songs saved by 3.7 as sections that count up become transitions, with their time", () => {
  const saved = { limitSec: 0, parts: [
    { id: "s", title: "Canción 1", seconds: 280, transition: false, live: false, manual: true, up: true },
    { id: "a", title: "A", seconds: 60, transition: false, live: false, manual: true, up: false },
  ] };
  const { parts } = createSequence(upgradeSequence(saved));
  assert.deepEqual(parts.map(({ title, seconds, transition, manual, auto, up }) => [title, seconds, transition, manual, auto, up]),
    [["Canción 1", 280, true, true, false, true], ["A", 60, false, true, false, false]]);
});
