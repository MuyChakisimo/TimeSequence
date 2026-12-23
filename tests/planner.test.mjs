import test from "node:test";
import assert from "node:assert/strict";
import { autoFill, buildPlan, MIN_AUTO_SECTION } from "../js/engine/planner.js";
import { createSequence } from "../js/engine/sequence.js";
import { createMeetingPreset } from "../js/data/meeting.js";

const meeting = () => createSequence(createMeetingPreset());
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
  assert.deepEqual(autos(plan), Array(3).fill(MIN_AUTO_SECTION));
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
