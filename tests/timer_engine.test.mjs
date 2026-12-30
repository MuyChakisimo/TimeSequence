import test from "node:test";
import assert from "node:assert/strict";
import { EventBus } from "../js/core/event_bus.js";
import { TimerEngine } from "../js/engine/timer_engine.js";
import { createMeetingPreset } from "../js/data/meeting.js";
import { upgradeSequence } from "../js/data/migrate.js";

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
  const { engine, wait } = setup({ ...three, continueAtEnd: true });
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
});

test("time saved with nobody to use it is shown at the end", () => {
  const { engine, wait } = setup(three);
  engine.toggle(); wait(40); engine.next(); wait(40);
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
  const remove = (id) => engine.edit({ parts: engine.sequence.parts.filter((p) => p.id !== id) });
  remove("a");
  assert.deepEqual(at(engine), ["b", "part", "running", 30]);
  remove("b"); remove("c");
  assert.deepEqual([engine.snapshot().status, engine.snapshot().segment], ["idle", null]);
});

const allMoveOn = (preset) => ({ ...preset, parts: preset.parts.map((part) => ({ ...part, manual: false })) });

test("a full meeting ends after exactly 105 minutes", () => {
  const { engine, wait } = setup(allMoveOn(createMeetingPreset()));
  engine.toggle();
  for (let i = 0; i < 105 * 60 - 1; i++) wait(1);
  assert.equal(engine.snapshot().status, "running");
  wait(1);
  assert.equal(engine.snapshot().status, "done");
});

const withGaps = {
  limitSec: 1000,
  parts: [
    { id: "a", title: "A", seconds: 100 }, { id: "x", transition: true, seconds: 60 },
    { id: "b", title: "B", seconds: 100 }, { id: "y", transition: true, seconds: 60 },
    { id: "c", title: "C", seconds: 100 }, { id: "s", title: "S", seconds: 580 },
  ],
};
const order = (engine) => engine.plan.segments.map((s) => s.id).join("");

test("transitions move like any other box and the total stays exact", () => {
  const { engine } = setup(withGaps);
  engine.movePart("x", "s");
  assert.equal(order(engine), "abycxs");
  engine.movePart("x", null);
  assert.equal(order(engine), "abycsx");
  assert.equal(engine.plan.total, 1000);
});

test("moving a later transition does not disturb the one running", () => {
  const { engine, wait } = setup(withGaps);
  engine.toggle(); wait(110);
  engine.movePart("y", "s");
  assert.equal(order(engine), "axbcys");
  assert.deepEqual(at(engine), ["x", "part", "running", 50]);
  engine.movePart("x", "s");
  assert.equal(order(engine), "axbcys");
});

test("keyboard moves one place", () => {
  const { engine } = setup(withGaps);
  engine.nudge("b", -1);
  assert.equal(order(engine), "bxaycs");
  engine.nudge("b", 1);
  assert.equal(order(engine), "axbycs");
  engine.nudge("x", 1);
  assert.equal(order(engine), "abxycs");
  engine.nudge("x", -1);
  engine.nudge("a", -1);
  engine.nudge("s", 1);
  assert.equal(order(engine), "axbycs");
});

test("+/- changes the current countdown, running, paused or idle", () => {
  const { engine, wait } = setup(three);
  engine.adjust(30);
  assert.equal(at(engine)[3], 90);
  engine.toggle(); wait(40);
  engine.adjust(60);
  assert.deepEqual(at(engine), ["a", "part", "running", 110]);
  engine.toggle();
  engine.adjust(-60);
  assert.deepEqual(at(engine), ["a", "part", "paused", 50]);
  assert.equal(engine.adjust(-60), false);
  assert.equal(at(engine)[3], 50);
});

test("adding time to a part takes it from the open transitions still to come", () => {
  const parts = withGaps.parts.map((part) => (part.transition ? { ...part, auto: true } : part));
  const { engine, wait } = setup({ ...withGaps, parts });
  engine.toggle(); wait(10); engine.adjust(60);
  assert.deepEqual(["x", "y"].map((id) => engine.plan.times.get(id)), [30, 30]);
  assert.equal(engine.plan.total, 1000);
});

/* ---------- manual and live parts, stop ---------- */

const talks = (changes = {}) => ({
  limitSec: 1000,
  parts: [
    { id: "a", title: "A", seconds: 100, manual: true }, { id: "x", transition: true, auto: true },
    { id: "b", title: "B", seconds: 200, manual: true, ...changes.b }, { id: "s", title: "S", seconds: 600, live: true, ...changes.s },
    { id: "e", title: "E", seconds: 50 },
  ],
});
const time = (engine, id) => engine.snapshot().plan.times.get(id);
const endsIn = (engine) => Math.round(engine.snapshot().totalLeftMs / 1000);

test("a manual part counts up until Next, and the live one gives the time back", () => {
  const { engine, wait } = setup(talks());
  assert.equal(time(engine, "x"), 50);
  engine.toggle(); wait(100);
  assert.deepEqual([...at(engine), engine.snapshot().overtime], ["a", "part", "running", 0, true]);
  wait(30);
  assert.deepEqual(at(engine), ["a", "part", "running", -30]);
  assert.deepEqual([time(engine, "s"), time(engine, "x"), endsIn(engine)], [570, 50, 870]);
  engine.next();
  assert.deepEqual(at(engine), ["x", "part", "running", 50]);
  wait(50);
  assert.equal(at(engine)[0], "b");
  wait(200); engine.next();
  assert.deepEqual(at(engine), ["s", "part", "running", 570]);
  wait(570 + 49);
  assert.deepEqual(at(engine), ["e", "part", "running", 1]);
  wait(1);
  assert.equal(engine.snapshot().status, "done");
});

test("several manual parts, late or early, all feed the live ones", () => {
  const manual = (id, seconds) => ({ id, title: id, seconds, manual: true });
  const { engine, wait } = setup({ parts: [manual("a", 100), manual("b", 100), { id: "s", title: "S", seconds: 300, live: true }, manual("c", 100), { id: "u", title: "U", seconds: 600, live: true }] });
  engine.toggle();
  wait(130); engine.next(); // 30 late
  assert.deepEqual([time(engine, "s"), time(engine, "u")], [290, 580]);
  wait(115); engine.next(); // 45 late in all
  assert.deepEqual([time(engine, "s"), time(engine, "u"), endsIn(engine)], [285, 570, 955]);
  wait(285); // the live one moves on by itself
  assert.equal(at(engine)[0], "c");
  wait(70); engine.next(); // 30 early: 15 late in all
  assert.deepEqual([...at(engine), endsIn(engine)], ["u", "part", "running", 600, 600]);
  wait(600);
  assert.equal(engine.snapshot().status, "done"); // 1200 seconds, as planned
});

test("finishing early gives time to the live part", () => {
  const { engine, wait } = setup(talks());
  engine.toggle(); wait(60); engine.next();
  assert.deepEqual([time(engine, "s"), engine.extraSeconds, endsIn(engine)], [640, 0, 940]);
});

test("a pause is made up for, and the time drops while paused", () => {
  const { engine, wait } = setup(talks());
  engine.toggle(); wait(10); engine.toggle(); wait(25);
  assert.deepEqual([at(engine)[3], time(engine, "s"), endsIn(engine)], [90, 575, 965]);
  engine.toggle();
  assert.deepEqual([at(engine)[3], endsIn(engine)], [90, 965]);
});

test("pausing the live part itself takes the time from it", () => {
  const { engine, wait } = setup(talks());
  engine.toggle(); wait(100); engine.next(); wait(50); wait(200); engine.next(); wait(100);
  engine.toggle(); wait(60); engine.toggle();
  assert.deepEqual([...at(engine), endsIn(engine)], ["s", "part", "running", 440, 490]);
});

test("live parts can give all their time; then the end moves", () => {
  const { engine, wait } = setup(talks());
  engine.toggle(); wait(100 + 400);
  assert.deepEqual([time(engine, "s"), endsIn(engine)], [200, 500]);
  wait(300);
  assert.deepEqual([time(engine, "s"), endsIn(engine)], [0, 300]);
});

test("without live parts, running late only moves the end", () => {
  const { engine, wait } = setup(talks({ s: { live: false } }));
  engine.toggle(); wait(130);
  assert.deepEqual([time(engine, "s"), time(engine, "x"), endsIn(engine)], [600, 50, 900]);
});

test("two live parts share the difference", () => {
  const { engine, wait } = setup(talks({ b: { live: true } }));
  engine.toggle(); wait(180);
  assert.deepEqual([time(engine, "b"), time(engine, "s")], [180, 540]);
});

test("a live part given time by hand while running moves the end and goes on adjusting", () => {
  const { engine, wait } = setup(talks());
  engine.toggle(); wait(130);
  const end = endsIn(engine);
  engine.adjust(60, "s");
  assert.deepEqual([time(engine, "s"), endsIn(engine)], [630, end + 60]);
  wait(20);
  assert.deepEqual([time(engine, "s"), engine.sequence.parts[3].live], [610, true]);
  engine.adjust(-120, "s"); wait(10);
  assert.equal(time(engine, "s"), 480);
});

test("+/- on one of two live parts, or on one with no time left, changes it by that much", () => {
  const two = setup(talks({ b: { live: true } }));
  two.engine.toggle(); two.wait(180);
  two.engine.adjust(60, "s");
  assert.ok(Math.abs(time(two.engine, "s") - 600) <= 1 && Math.abs(time(two.engine, "b") - 180) <= 1);
  const late = setup(talks());
  late.engine.toggle(); late.wait(900);
  late.engine.adjust(60, "s");
  assert.equal(time(late.engine, "s"), 60);
});

test("+/- also works on someone who is over", () => {
  const { engine, wait } = setup(talks());
  engine.toggle(); wait(130);
  assert.equal(engine.adjust(-30), false);
  engine.adjust(60);
  assert.deepEqual([at(engine)[3], engine.snapshot().overtime, time(engine, "s")], [30, false, 540]);
});

test("taking time from a simple timer does not bring it back at the end", () => {
  const { engine, wait } = setup({ parts: [{ id: "t", seconds: 100 }] });
  engine.toggle(); wait(10); engine.adjust(-30); wait(60);
  assert.equal(engine.snapshot().status, "done");
});

test("stop ends everything, and play begins again with the original times", () => {
  const { engine, wait } = setup(talks());
  engine.toggle(); wait(130); engine.stop(); wait(500);
  assert.deepEqual([engine.snapshot().status, engine.isActive, engine.extraSeconds], ["done", false, 0]);
  engine.toggle();
  assert.deepEqual([...at(engine), time(engine, "s"), endsIn(engine)], ["a", "part", "running", 100, 600, 1000]);
});

test("the last part, if manual, ends with Next", () => {
  const { engine, wait } = setup({ continueAtEnd: true, parts: [{ id: "a", seconds: 10, manual: true }] });
  engine.toggle(); wait(15);
  assert.equal(engine.snapshot().overtime, true);
  engine.next();
  assert.equal(engine.snapshot().status, "done");
});

test("going back and forward keeps the end in place", () => {
  const { engine, wait } = setup(talks());
  engine.toggle(); wait(120); engine.next(); engine.prev();
  assert.deepEqual([...at(engine), time(engine, "s")], ["a", "part", "running", 100, 600 - 120]);
});

test("a reload while someone is over keeps counting", () => {
  const { engine, wait, storage, clock } = setup(talks());
  engine.toggle(); wait(110);
  clock.now += 20_000;
  const again = new TimerEngine({ bus: new EventBus(), storage, now: () => clock.now });
  again.start();
  assert.deepEqual([...at(again), time(again, "s")], ["a", "part", "running", -30, 570]);
});

test("a real meeting with late, early and paused moments ends on time", () => {
  const { engine, wait } = setup(createMeetingPreset());
  const extra = { "1.": 95, "2.": -40, "4.": 20, "7.": 61 }; // seconds over or under
  engine.toggle();
  let seconds = 0;
  for (; engine.isActive && seconds < 7000; seconds++) {
    const { segment, leftMs } = engine.snapshot();
    const over = Object.entries(extra).find(([start]) => segment.title?.startsWith(start))?.[1] ?? 0;
    if (segment.manual && leftMs <= -over * 1000) engine.next();
    if (seconds === 1000) { engine.toggle(); wait(45); engine.toggle(); seconds += 45; }
    wait(1);
  }
  assert.ok(Math.abs(seconds - 105 * 60) <= 1, String(seconds));
});

test("a sequence saved by 2.1 keeps its transitions, colors and place", () => {
  const old = {
    name: "R", limitSec: 1000, gapSec: 60, startTime: "19:00",
    parts: [
      { id: "a", title: "A", seconds: 100, section: "tesoros", auto: false },
      { id: "b", title: "B", seconds: 100, section: "vida", auto: false },
      { id: "s", title: "S", seconds: 0, section: "none", auto: true },
    ],
  };
  const run = { status: "running", phase: "part", currentId: "gap:a", endsAt: 1_020_000, leftMs: 60_000, frozen: { a: 100, "gap:a": 60 }, skipped: {} };
  const { storage, clock } = setup(null, { sequence: old, run });
  const engine = new TimerEngine({ bus: new EventBus(), storage, now: () => clock.now, upgrade: (s) => upgradeSequence(s, { continueAtEnd: true }) });
  assert.deepEqual(engine.plan.segments.map((s) => [s.id, s.seconds, s.color]), [["a", 100, "teal"], ["gap:a", 60, "gray"], ["b", 100, "red"], ["s", 740, "gray"]]);
  assert.deepEqual(at(engine), ["gap:a", "part", "running", 20]);
  assert.deepEqual([engine.sequence.continueAtEnd, engine.sequence.startTime], [true, "19:00"]);
});

test("moving a section leaves the transitions between sections", () => {
  const { engine } = setup(withGaps);
  engine.movePart("c", "a");
  assert.equal(order(engine), "cxaybs");
  engine.movePart("c", "y");
  assert.equal(order(engine), "axcybs");
  engine.movePart("a", null);
  assert.equal(order(engine), "cxbysa");
});

test("a section can't trade places with one that already played", () => {
  const { engine, wait } = setup(withGaps);
  engine.toggle(); wait(110);
  engine.nudge("b", -1);
  engine.movePart("b", "a");
  assert.equal(order(engine), "axbycs");
  engine.movePart("s", "b");
  assert.equal(order(engine), "axsybc");
});

test("beats land exactly when the seconds on screen change", () => {
  const { engine, clock } = setup(three);
  assert.equal(engine.msToNextSecond(), 1000);
  engine.toggle();
  clock.now += 250;
  assert.equal(engine.msToNextSecond(), 750);
  clock.now += 750;
  assert.equal(engine.msToNextSecond(), 1000);
});

test("counting past the end also beats on the second", () => {
  const { engine, clock } = setup({ ...three, continueAtEnd: true });
  engine.toggle();
  clock.now += 10 * 60_000 + 300;
  engine.tick();
  assert.equal(at(engine)[1], "over");
  assert.equal(engine.msToNextSecond(), 700);
});

test("+/- can change a part still to come, but not one already played", () => {
  const { engine, wait } = setup(withGaps);
  engine.toggle(); wait(110);
  assert.equal(engine.adjust(30, "a"), false);
  assert.equal(engine.adjust(30, "b"), true);
  assert.equal(engine.plan.times.get("b"), 130);
  assert.equal(engine.adjust(-60, "y"), false);
  assert.deepEqual(at(engine), ["x", "part", "running", 50]);
  assert.equal(engine.plan.total, 1030);
});

test("clearing leaves nothing on screen", () => {
  const { engine } = setup(three);
  engine.toggle(); engine.load({});
  assert.equal(engine.snapshot().segment, null);
  assert.equal(engine.snapshot().status, "idle");
});

test("time added to an open transition still to come is really given, and the live part pays for it", () => {
  const { engine, wait } = setup(talks());
  engine.toggle(); wait(10);
  assert.equal(time(engine, "x"), 50);
  engine.adjust(30, "x");
  assert.deepEqual([time(engine, "x"), time(engine, "s"), endsIn(engine)], [80, 570, 990]);
});

test("someone over whose part stops being manual ends now, and is counted once", () => {
  const { engine, wait } = setup(talks());
  const ended = [];
  engine.bus.on("run:ended", (event) => ended.push(event));
  engine.toggle(); wait(150);
  engine.updatePart("a", { manual: false }); wait(1);
  assert.deepEqual(at(engine), ["x", "part", "running", 49]);
  engine.stop();
  assert.deepEqual([ended[0].run.used.a, ended[0].run.used.x], [150_000, 1000]);
});

test("a meeting left paused until another day ends at the pause; a short pause goes on", () => {
  for (const [hours, status] of [[1, "paused"], [24, "idle"]]) {
    const { engine, wait, storage, clock } = setup(talks());
    engine.toggle(); wait(60); engine.toggle();
    clock.now += hours * 3600_000;
    const bus = new EventBus();
    const ended = [];
    bus.on("run:ended", (event) => ended.push(event));
    const again = new TimerEngine({ bus, storage, now: () => clock.now });
    again.start();
    assert.equal(again.snapshot().status, status);
    if (status === "idle") assert.equal(ended[0].run.endedAt - ended[0].run.startedAt, 60_000);
  }
});

test("stop pressed the instant the last part ends still leaves one report", () => {
  const { engine, clock } = setup(three);
  const ended = [];
  engine.bus.on("run:ended", (event) => ended.push(event));
  engine.toggle();
  clock.now += 100_000; // no tick yet
  engine.stop();
  assert.deepEqual([ended.length, engine.snapshot().status], [1, "done"]);
});

test("a live part with no time left is passed, and going back to it gives it its own time", () => {
  const { engine, wait } = setup({ parts: [
    { id: "a", title: "Push-ups", seconds: 40, manual: true }, { id: "r", title: "Rest", seconds: 20, live: true }, { id: "b", title: "Squats", seconds: 40, manual: true },
  ] });
  engine.toggle(); wait(70);
  engine.next();
  assert.deepEqual(at(engine), ["b", "part", "running", 40]);
  engine.prev(); wait(5);
  assert.deepEqual(at(engine), ["r", "part", "running", 15]);
});

test("a manual transition counts up until Next, and past its share the live part pays", () => {
  const { engine, wait } = setup({ limitSec: 760, parts: [
    { id: "a", title: "A", seconds: 100, manual: true }, { id: "x", transition: true, auto: true, manual: true },
    { id: "s", title: "S", seconds: 600, live: true },
  ] });
  const up = () => { const s = engine.snapshot(); return [s.segment.id, s.countsUp, Math.floor(s.elapsedMs / 1000), time(engine, "s")]; };
  engine.toggle(); wait(100); engine.next();
  assert.deepEqual(up(), ["x", true, 0, 600]);
  wait(40);
  assert.deepEqual(up(), ["x", true, 40, 600]);
  wait(50);
  assert.deepEqual(up(), ["x", true, 90, 570]);
  engine.toggle(); wait(5); engine.toggle(); wait(1);
  assert.deepEqual(up(), ["x", true, 91, 564]);
  engine.next();
  assert.deepEqual([engine.snapshot().segment.id, engine.snapshot().countsUp], ["s", false]);
});

test("a manual transition still runs when there is no time set aside for it", () => {
  const { engine, wait } = setup({ limitSec: 100, parts: [
    { id: "a", title: "A", seconds: 50 }, { id: "x", transition: true, auto: true, manual: true }, { id: "s", title: "S", seconds: 50, live: true },
  ] });
  engine.toggle(); wait(50); wait(10);
  assert.deepEqual([engine.snapshot().segment.id, engine.snapshot().elapsedMs, time(engine, "s")], ["x", 10_000, 40]);
  assert.equal(engine.adjust(30), false);
});

test("Next on a last part that counts up ends the sequence, early or late", () => {
  for (const seconds of [30, 90]) {
    const { engine, wait } = setup({ continueAtEnd: true, parts: [{ id: "a", title: "A", seconds: 10 }, { id: "z", title: "Song", transition: true, seconds: 60, manual: true }] });
    assert.equal(engine.snapshot().next.title, "Song");
    engine.toggle(); wait(10); wait(seconds); engine.next();
    assert.equal(engine.snapshot().status, "done");
  }
});
