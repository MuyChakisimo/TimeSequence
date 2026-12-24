import test from "node:test";
import assert from "node:assert/strict";
import { autoFill, buildPlan } from "../js/engine/planner.js";
import { createSequence } from "../js/engine/sequence.js";
import { createMeetingPreset, MEETING_LIMIT, withTransitions } from "../js/data/meeting.js";
import { makeTransitionsAuto } from "../js/data/migrate.js";

const automatic = () => createSequence(createMeetingPreset());
const meeting = () => { // with transitions fixed at 1 minute
  const sequence = automatic();
  sequence.parts.forEach((part) => part.transition && (part.auto = false));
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
  assert.deepEqual(autos(plan).filter((s) => s !== 60), [280, 280, 280]);
});

test("a longer or shorter part is absorbed by every automatic one", () => {
  for (const change of [5 * 60, -5 * 60]) {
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

test("turning auto on does not change a time by itself", () => {
  const sequence = automatic();
  const part = sequence.parts.find((p) => p.title.startsWith("2."));
  part.auto = true;
  assert.equal(buildPlan(sequence).times.get(part.id), 600);
});

test("older presets get automatic transitions with the same times", () => {
  const old = meeting();
  old.parts[4].seconds += 77;
  const now = createSequence(makeTransitionsAuto(old));
  assert.deepEqual([...buildPlan(now).times], [...buildPlan(old).times]);
  assert.ok(now.parts.every((part) => !part.transition || part.auto));
});

test("an imported week fills the meeting with about a minute between parts", () => {
  const parts = withTransitions([
    { title: "S", auto: true }, { title: "I", seconds: 60 }, { title: "1", seconds: 600, section: "tesoros" },
    { title: "2", seconds: 600, section: "tesoros" }, { title: "3", seconds: 240, section: "tesoros" },
    { title: "4", seconds: 720, section: "maestros" }, { title: "S", auto: true, section: "vida" },
    { title: "5", seconds: 900, section: "vida" }, { title: "6", seconds: 1800, section: "vida" },
    { title: "C", seconds: 180 }, { title: "S", auto: true },
  ]);
  const plan = buildPlan(createSequence({ limitSec: MEETING_LIMIT, parts }));
  assert.equal(plan.total, MEETING_LIMIT);
  assert.ok(gaps(plan).every((s) => s >= 45 && s <= 80), String(gaps(plan)));
});
