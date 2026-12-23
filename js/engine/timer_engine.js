import { buildPlan } from "./planner.js";
import { createPart, createSequence } from "./sequence.js";

// The one source of truth for the running timer.
//
// Time is stored as "when does this segment end", never as a counter, so the
// timer stays right after the device sleeps, the tab is throttled or the page
// reloads.
//
// Emits: "change" when something other than time moved, "tick" about 5x a second.
// status: idle | running | paused | done
// phase:  part | extra (time saved by skipping) | over (counting past the end)

const STALE_AFTER_MS = 2 * 60 * 60 * 1000;
const RESTART_GRACE_MS = 2000;

const freshRun = () => ({
  status: "idle",
  phase: "part",
  currentId: null,
  endsAt: 0,
  leftMs: 0,
  frozen: {},
  skipped: {},
});

export class TimerEngine {
  constructor({ bus, storage, now = Date.now }) {
    this.bus = bus;
    this.storage = storage;
    this.now = now;
    this.sequence = createSequence(storage.load("sequence") || {});
    this.run = { ...freshRun(), ...storage.load("run") };
    this.continueAtEnd = storage.load("continueAtEnd", false);
    this.#replan();
  }

  start() {
    this.#catchUp();
    // Left running since an earlier day: begin fresh instead of counting on.
    const { status, phase, endsAt } = this.run;
    const stale = status === "running" && phase === "over" && this.now() - endsAt > STALE_AFTER_MS;
    if (stale) this.restart();
    else this.#commit();
    setInterval(() => this.tick(), 200);
  }

  tick() {
    if (this.run.status !== "running") return;
    if (this.#catchUp()) this.#commit();
    this.bus.emit("tick", this.snapshot());
  }

  /* ---------- reading ---------- */

  get isActive() {
    return this.run.status === "running" || this.run.status === "paused";
  }

  get extraSeconds() {
    return Object.values(this.run.skipped).reduce((sum, s) => sum + s, 0);
  }

  get index() {
    return this.plan.segments.findIndex((s) => s.id === this.run.currentId);
  }

  snapshot() {
    const { run, plan, index } = this;
    const segment = plan.segments[index] ?? null;
    const isPart = run.phase === "part";
    const durationMs = (isPart ? (segment?.seconds ?? 0) : run.phase === "extra" ? this.extraSeconds : 0) * 1000;
    const leftMs =
      run.status === "running" ? run.endsAt - this.now()
      : run.status === "paused" ? run.leftMs
      : run.status === "done" ? 0
      : durationMs;

    const later = isPart
      ? plan.segments.slice(index + 1).reduce((sum, s) => sum + s.seconds, 0) + this.extraSeconds
      : 0;

    return {
      status: run.status,
      phase: run.phase,
      segment,
      index,
      next: isPart ? (plan.segments.slice(index + 1).find((s) => s.kind === "part") ?? null) : null,
      durationMs,
      leftMs,
      totalLeftMs: run.status === "done" ? 0 : Math.max(0, leftMs) + later * 1000,
      extraSeconds: this.extraSeconds,
      plan,
      sequence: this.sequence,
    };
  }

  // Parts at or before the current one are locked while the timer is active.
  canMove(partId) {
    if (!this.isActive) return true;
    if (this.run.phase !== "part") return false;
    return this.plan.segments.findIndex((s) => s.id === partId) > this.index;
  }

  /* ---------- controls ---------- */

  toggle() {
    const { run } = this;
    if (!this.plan.segments.length) return;

    if (run.status === "running") {
      this.#catchUp();
      if (run.status === "running") {
        run.leftMs = run.endsAt - this.now();
        run.status = "paused";
      }
    } else if (run.status === "paused") {
      run.endsAt = this.now() + run.leftMs;
      run.status = "running";
    } else {
      if (run.status === "done") this.run = { ...freshRun(), currentId: this.plan.segments[0].id };
      this.run.status = "running";
      this.#enter(this.run.currentId, this.now());
    }
    this.#commit();
  }

  next() {
    const { run, index, plan } = this;
    if (index < 0 || run.status === "done") return;

    if (run.status === "idle") {
      const following = plan.segments[index + 1];
      if (following) run.currentId = following.id;
    } else {
      const left = Math.max(0, Math.round(this.snapshot().leftMs / 1000));
      if (run.phase === "part" && left > 0) run.skipped[run.currentId] = left;
      if (run.phase === "part") this.#advance(this.now());
      else run.status = "done";
    }
    this.#commit();
  }

  // Restarts the current segment, or goes back one if it has only just begun.
  prev() {
    const { run, index, plan } = this;
    if (index < 0) return;

    if (run.status === "idle") {
      run.currentId = plan.segments[Math.max(0, index - 1)].id;
    } else {
      const { leftMs, durationMs } = this.snapshot();
      const justBegan = run.phase === "part" && run.status !== "done" && durationMs - leftMs < RESTART_GRACE_MS;
      const target = plan.segments[justBegan ? Math.max(0, index - 1) : index];
      if (run.status === "done") run.status = "paused";
      run.phase = "part";
      delete run.skipped[target.id];
      this.#enter(target.id, this.now());
    }
    this.#commit();
  }

  restart() {
    this.run = freshRun();
    this.#replan();
    this.#commit();
  }

  setContinueAtEnd(enabled) {
    this.continueAtEnd = Boolean(enabled);
    this.storage.save("continueAtEnd", this.continueAtEnd);
    this.bus.emit("change", this.snapshot());
  }

  /* ---------- editing ---------- */

  load(sequence) {
    this.sequence = createSequence(sequence);
    this.restart();
  }

  // Replaces the sequence but keeps the timer running where it is.
  edit(changes) {
    const { run } = this;
    const oldIndex = this.index;
    const before = this.sequence.parts;
    this.sequence = createSequence({ ...this.sequence, ...changes });

    for (const part of this.sequence.parts) {
      const old = before.find((p) => p.id === part.id);
      const retimed = !old || old.seconds !== part.seconds || old.auto !== part.auto;
      if (!(part.id in run.frozen) || part.auto || !retimed) continue;
      const delta = (part.seconds - run.frozen[part.id]) * 1000;
      run.frozen[part.id] = part.seconds;
      if (run.currentId === part.id && run.phase === "part") {
        run.endsAt += delta;
        run.leftMs += delta;
      }
    }

    // Not started yet: whatever is first after the edit is what plays first.
    if (run.status === "idle" && oldIndex <= 0) run.currentId = null;
    this.#replan();
    if (this.index < 0) {
      const fallback = this.plan.segments[Math.max(0, Math.min(oldIndex, this.plan.segments.length - 1))];
      if (!fallback) this.run = freshRun();
      else if (this.isActive && run.phase === "part") this.#enter(fallback.id, this.now());
      else run.currentId = fallback.id;
    }
    this.#commit();
  }

  addPart(part) {
    this.edit({ parts: [...this.sequence.parts, part] });
  }

  updatePart(segmentId, changes) {
    const id = this.#ownId(segmentId);
    this.edit({ parts: this.sequence.parts.map((p) => (p.id === id ? { ...p, ...changes } : p)) });
  }

  removePart(segmentId) {
    const id = this.#ownId(segmentId);
    this.edit({ parts: this.sequence.parts.filter((p) => p.id !== id) });
  }

  // Puts a part or transition right before another, or last when beforeId is
  // null. Returns the id of the moved item, which is new for a transition that
  // was automatic until now.
  movePart(segmentId, beforeSegmentId) {
    let id = segmentId;
    let beforeId = beforeSegmentId;
    if (id === beforeId || !this.canMove(id) || (beforeId && !this.canMove(beforeId))) return id;
    if (this.#isAutoGap(id)) {
      const ids = this.#fixTransitions();
      id = ids.get(id);
      beforeId = ids.get(beforeId) ?? beforeId;
    } else if (this.#isAutoGap(beforeId)) {
      // Automatic transitions follow the parts, so aim for the part after it.
      beforeId = this.plan.segments[this.plan.segments.findIndex((s) => s.id === beforeId) + 1].id;
      if (id === beforeId) return id;
    }
    const parts = this.sequence.parts.filter((p) => p.id !== id);
    const moved = this.sequence.parts.find((p) => p.id === id);
    const at = beforeId ? parts.findIndex((p) => p.id === beforeId) : parts.length;
    parts.splice(at, 0, moved);
    this.edit({ parts });
    return id;
  }

  // Moves one place left (-1) or right (1), for the keyboard.
  nudge(id, direction) {
    const list = this.plan.segments.filter((s) => this.#isAutoGap(id) || !this.#isAutoGap(s.id));
    const at = list.findIndex((s) => s.id === id);
    if (!list[at + direction]) return id;
    return this.movePart(id, direction < 0 ? list[at - 1].id : (list[at + 2]?.id ?? null));
  }

  /* ---------- internals ---------- */

  #isAutoGap(id) {
    return Boolean(id) && !this.sequence.parts.some((p) => p.id === id) && this.plan.segments.some((s) => s.id === id);
  }

  // The id to edit: an automatic transition first becomes an item of its own.
  #ownId(id) {
    return this.#isAutoGap(id) ? this.#fixTransitions().get(id) : id;
  }

  // Turns every automatic transition into an item the user can place freely.
  // From then on they stay where they are. Returns old id -> new id.
  #fixTransitions() {
    const ids = new Map();
    const parts = this.plan.segments.map((segment) => {
      const part = this.sequence.parts.find((p) => p.id === segment.id);
      if (part) return part;
      const gap = createPart({ transition: true, seconds: segment.seconds });
      ids.set(segment.id, gap.id);
      return gap;
    });
    const rename = (record) =>
      Object.fromEntries(Object.entries(record).map(([id, value]) => [ids.get(id) ?? id, value]));
    this.run.frozen = rename(this.run.frozen);
    this.run.skipped = rename(this.run.skipped);
    this.run.currentId = ids.get(this.run.currentId) ?? this.run.currentId;
    this.sequence = createSequence({ ...this.sequence, gapSec: 0, parts });
    this.#replan();
    return ids;
  }

  #replan() {
    this.plan = buildPlan(this.sequence, this.run.frozen);
    if (this.run.currentId === null) this.run.currentId = this.plan.segments[0]?.id ?? null;
  }

  #commit() {
    this.#replan();
    this.storage.save("sequence", this.sequence);
    this.storage.save("run", this.run);
    this.bus.emit("change", this.snapshot());
  }

  // Begins a segment at time `at`, fixing its length from here on.
  #enter(id, at) {
    const segment = this.plan.segments.find((s) => s.id === id);
    this.run.currentId = id;
    this.run.frozen[id] = segment.seconds;
    this.run.leftMs = segment.seconds * 1000;
    this.run.endsAt = at + this.run.leftMs;
  }

  #advance(at) {
    const { run } = this;
    const following = run.phase === "part" ? this.plan.segments[this.index + 1] : null;

    if (following) {
      this.#enter(following.id, at);
      this.#replan();
    } else if (run.phase === "part" && this.extraSeconds > 0) {
      run.phase = "extra";
      run.leftMs = this.extraSeconds * 1000;
      run.endsAt = at + run.leftMs;
    } else if (this.continueAtEnd) {
      run.phase = "over";
      run.leftMs = 0;
      run.endsAt = at;
    } else {
      run.status = "done";
    }
  }

  // Moves through every segment that has already ended. True if any did.
  #catchUp() {
    let moved = false;
    while (this.run.status === "running" && this.run.phase !== "over" && this.now() >= this.run.endsAt) {
      this.#advance(this.run.endsAt);
      moved = true;
    }
    return moved;
  }
}
