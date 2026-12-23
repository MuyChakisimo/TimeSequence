import test from "node:test";
import assert from "node:assert/strict";
import { buildPlan, MIN_AUTO_SECONDS } from "../js/engine/planner.js";
import { createSequence } from "../js/engine/sequence.js";
import { createMeetingTemplate } from "../js/data/default_template.js";

const meeting = () => createSequence(createMeetingTemplate());

test("the meeting fills exactly 1 h 45 min", () => {
  const plan = buildPlan(meeting());
  assert.equal(plan.total, 105 * 60);
  assert.equal(plan.overBy, 0);
  assert.equal(plan.segments.filter((s) => s.kind === "gap").length, 6);
  assert.deepEqual(plan.segments.filter((s) => s.auto).map((s) => s.seconds), [280, 280, 280]);
});

test("rounding never loses a second", () => {
  const sequence = meeting();
  sequence.parts[1].seconds += 1;
  assert.equal(buildPlan(sequence).total, 105 * 60);
});

test("too many minutes keeps songs at the minimum and reports the excess", () => {
  const sequence = meeting();
  sequence.parts[2].seconds += 20 * 60;
  const plan = buildPlan(sequence);
  assert.equal(plan.autoSeconds, MIN_AUTO_SECONDS);
  assert.equal(plan.overBy, 12 * 60);
});

test("segments that already started keep their length", () => {
  const sequence = meeting();
  sequence.parts[2].seconds += 4 * 60;
  const plan = buildPlan(sequence, { [sequence.parts[0].id]: 280 });
  assert.deepEqual(plan.segments.filter((s) => s.auto).map((s) => s.seconds), [280, 160, 160]);
  assert.equal(plan.total, 105 * 60);
});

test("basic timers get no limit, warning or transitions", () => {
  const plan = buildPlan(createSequence({ parts: [{ seconds: 60 }, { seconds: 30 }] }));
  assert.equal(plan.segments.length, 2);
  assert.equal(plan.overBy, 0);
});
