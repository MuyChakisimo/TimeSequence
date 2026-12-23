import test from "node:test";
import assert from "node:assert/strict";
import { EventBus } from "../js/core/event_bus.js";
import { TimerEngine } from "../js/engine/timer_engine.js";
import { createMeetingTemplate } from "../js/data/default_template.js";

function setup(sequence, data = {}) {
  const clock = { now: 1_000_000 };
  const storage = {
    load: (key, fallback = null) => (key in data ? structuredClone(data[key]) : fallback),
    save: (key, value) => (data[key] = structuredClone(value)),
  };
  const engine = new TimerEngine({ bus: new EventBus(), storage, now: () => clock.now });
  if (sequence) engine.load(sequence);
  const wait = (seconds) => { clock.now += seconds * 1000; engine.tick(); };
  return { engine, wait, clock, data, storage };
}
const three = { parts: [{ id: "a", title: "A", seconds: 60 }, { id: "b", title: "B", seconds: 30 }, { id: "c", title: "C", seconds: 10 }] };
const at = (engine) => [engine.snapshot().segment?.id, engine.snapshot().phase, engine.snapshot().status, Math.round(engine.snapshot().leftMs / 1000)];

test("jumps to the next part at zero and stops at the end", () => {
  const { engine, wait } = setup(three);
  engine.toggle();
  wait(60);
  assert.deepEqual(at(engine), ["b", "part", "running", 30]);
  wait(40);
  assert.equal(engine.snapshot().status, "done");
});

test("continues past the end when allowed", () => {
  const { engine, wait } = setup(three);
  engine.setContinueAtEnd(true);
  engine.toggle();
  wait(115);
  assert.deepEqual(at(engine), ["c", "over", "running", -15]);
});

test("stays on schedule after the device slept through a part", () => {
  const { engine, wait } = setup(three);
  engine.toggle();
  wait(70);
  assert.deepEqual(at(engine), ["b", "part", "running", 20]);
});

test("pause holds the time, resume continues", () => {
  const { engine, wait } = setup(three);
  engine.toggle(); wait(10); engine.toggle(); wait(500);
  assert.deepEqual(at(engine), ["a", "part", "paused", 50]);
  engine.toggle(); wait(5);
  assert.deepEqual(at(engine), ["a", "part", "running", 45]);
});

test("skipping saves time for the end, going back returns it", () => {
  const { engine, wait } = setup(three);
  engine.toggle(); wait(40); engine.next();
  assert.equal(engine.extraSeconds, 20);
  engine.prev();
  assert.deepEqual([engine.extraSeconds, ...at(engine)], [0, "a", "part", "running", 60]);
  wait(40); engine.next(); wait(40);
  assert.deepEqual(at(engine), ["c", "extra", "running", 20]);
  wait(20);
  assert.equal(engine.snapshot().status, "done");
});

test("a reload while running keeps the right place", () => {
  const { engine, wait, data, storage, clock } = setup(three);
  engine.toggle(); wait(10);
  clock.now += 55_000;
  const again = new TimerEngine({ bus: new EventBus(), storage, now: () => clock.now });
  again.tick();
  assert.deepEqual(at(again), ["b", "part", "running", 25]);
  assert.ok(data.run);
});

test("changing the current part's time adjusts the countdown", () => {
  const { engine, wait } = setup(three);
  engine.toggle(); wait(10);
  engine.updatePart("a", { seconds: 120 });
  assert.equal(at(engine)[3], 110);
  engine.updatePart("c", { seconds: 99 });
  assert.equal(at(engine)[3], 110);
});

test("only upcoming parts can move while running", () => {
  const { engine } = setup(three);
  engine.toggle();
  engine.movePart("c", "a");
  assert.deepEqual(engine.sequence.parts.map((p) => p.id), ["a", "b", "c"]);
  engine.movePart("c", "b");
  assert.deepEqual(engine.sequence.parts.map((p) => p.id), ["a", "c", "b"]);
});

test("before starting, a reorder changes what plays first", () => {
  const { engine } = setup(three);
  engine.movePart("c", "a");
  assert.equal(at(engine)[0], "c");
});

test("removing the current part moves on; removing all clears", () => {
  const { engine } = setup(three);
  engine.toggle();
  engine.removePart("a");
  assert.deepEqual(at(engine), ["b", "part", "running", 30]);
  engine.removePart("b"); engine.removePart("c");
  assert.deepEqual([engine.snapshot().status, engine.snapshot().segment], ["idle", null]);
});

test("a full meeting ends after exactly 105 minutes", () => {
  const { engine, wait } = setup(createMeetingTemplate());
  engine.toggle();
  for (let i = 0; i < 105 * 60 - 1; i++) wait(1);
  assert.equal(engine.snapshot().status, "running");
  wait(1);
  assert.equal(engine.snapshot().status, "done");
});

/* ---------- moving transitions ---------- */

const withGaps = {
  limitSec: 1000, gapSec: 60,
  parts: [
    { id: "a", title: "A", seconds: 100, section: "tesoros" },
    { id: "b", title: "B", seconds: 100, section: "tesoros" },
    { id: "c", title: "C", seconds: 100, section: "tesoros" },
    { id: "s", title: "S", auto: true },
  ],
};
const order = (engine) => engine.plan.segments.map((s) => (s.kind === "gap" ? "-" : s.id)).join("");
const gapIds = (engine) => engine.plan.segments.filter((s) => s.kind === "gap").map((s) => s.id);

test("a transition can move anywhere and the total stays exact", () => {
  const { engine } = setup(withGaps);
  assert.equal(order(engine), "a-b-cs");
  const id = engine.movePart(gapIds(engine)[0], "s");
  assert.equal(order(engine), "ab-c-s");
  assert.ok(gapIds(engine).includes(id));
  assert.equal(engine.plan.total, 1000);
  engine.movePart(id, "a");
  assert.equal(order(engine), "-ab-cs");
  engine.movePart(id, null);
  assert.equal(order(engine), "ab-cs-");
});

test("moving parts keeps untouched transitions automatic", () => {
  const { engine } = setup(withGaps);
  engine.movePart("c", gapIds(engine)[0]);
  assert.equal(order(engine), "a-c-bs");
  assert.equal(engine.sequence.gapSec, 60);
});

test("a transition can be retimed or removed", () => {
  const { engine } = setup(withGaps);
  engine.updatePart(gapIds(engine)[0], { seconds: 30 });
  assert.deepEqual(engine.plan.segments.filter((s) => s.kind === "gap").map((s) => s.seconds), [30, 60]);
  engine.removePart(gapIds(engine)[0]);
  assert.equal(order(engine), "ab-cs");
  assert.equal(engine.plan.total, 1000);
});

test("moving a later transition does not disturb the one running", () => {
  const { engine, wait } = setup(withGaps);
  engine.toggle(); wait(110);
  assert.equal(engine.snapshot().segment.kind, "gap");
  engine.movePart(gapIds(engine)[1], "s");
  assert.equal(order(engine), "a-bc-s");
  assert.deepEqual([engine.snapshot().segment.kind, at(engine)[3], engine.index], ["gap", 50, 1]);
  engine.movePart(gapIds(engine)[0], "s");
  assert.equal(order(engine), "a-bc-s");
});

test("keyboard moves one place for parts and transitions", () => {
  const { engine } = setup(withGaps);
  engine.nudge("b", -1);
  assert.equal(order(engine), "b-a-cs");
  const id = engine.nudge(gapIds(engine)[0], 1);
  assert.equal(order(engine), "ba--cs");
  engine.nudge(id, -1);
  assert.equal(order(engine), "b-a-cs");
});
