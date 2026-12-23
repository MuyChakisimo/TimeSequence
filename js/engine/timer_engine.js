import { buildPlan } from "./planner.js";
import { neighbor, reorder, swap } from "./reorder.js";
import { createSequence } from "./sequence.js";

// The one source of truth for the running timer.
//
// Time is stored as "when does this segment end", never as a counter, so the
// timer stays right after the device sleeps, the tab is throttled or the page
// reloads.
//
// Emits: "change" when something other than time moved, "tick" on every
// beat of js/core/ticker.js.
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
  constructor({ bus, storage, now = Date.now, upgrade = (saved) => saved }) {
    this.bus = bus;
    this.storage = storage;
    this.now = now;
    this.sequence = createSequence(upgrade(storage.load("sequence")) || {});
    this.run = { ...freshRun(), ...storage.load("run") };
    this.#replan();
  }

  start() {
    this.#catchUp();
    // Left running since an earlier day: begin fresh instead of counting on.
    const { status, phase, endsAt } = this.run;
    const stale = status === "running" && phase === "over" && this.now() - endsAt > STALE_AFTER_MS;
    if (stale) this.restart();
    else this.#commit();
    this.#saveSequence(); // it may have been upgraded
  }

  tick() {
    if (this.#catchUp()) this.#commit();
    this.bus.emit("tick", this.snapshot());
  }

  // How long until the seconds on screen change.
  msToNextSecond() {
    const { status, endsAt } = this.run;
    if (status !== "running") return 1000 - (this.now() % 1000);
    return (((endsAt - this.now()) % 1000) + 1000) % 1000 || 1000;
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
    const { run, plan, index, extraSeconds } = this;
    const segment = plan.segments[index] ?? null;
    const isPart = run.phase === "part";
    const durationMs = (isPart ? (segment?.seconds ?? 0) : run.phase === "extra" ? extraSeconds : 0) * 1000;
    const leftMs =
      run.status === "running" ? run.endsAt - this.now()
      : run.status === "paused" ? run.leftMs
      : run.status === "done" ? 0
      : durationMs;

    let later = isPart ? extraSeconds : 0;
    let next = null;
    for (let i = index + 1; isPart && i < plan.segments.length; i++) {
      later += plan.segments[i].seconds;
      if (!next && plan.segments[i].kind === "part") next = plan.segments[i];
    }

    return {
      status: run.status,
      phase: run.phase,
      segment,
      index,
      next,
      durationMs,
      leftMs,
      totalLeftMs: run.status === "done" ? 0 : Math.max(0, leftMs) + later * 1000,
      extraSeconds,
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

  // Adds or removes time on the current segment or one still to come.
  // False if it can't be done.
  canAdjust(deltaSec, id = this.run.currentId) {
    const { segment, index, phase, status, leftMs, plan } = this.snapshot();
    const at = plan.segments.findIndex((s) => s.id === id);
    if (at < 0 || phase !== "part" || status === "done" || (this.isActive && at < index)) return false;
    const nowMs = id === segment.id ? leftMs : plan.segments[at].seconds * 1000;
    return nowMs + deltaSec * 1000 > 0;
  }

  adjust(deltaSec, id = this.run.currentId) {
    if (!this.canAdjust(deltaSec, id)) return false;
    this.updatePart(id, { seconds: this.plan.times.get(id) + deltaSec, auto: false });
    return true;
  }

  /* ---------- editing ---------- */

  load(sequence) {
    this.sequence = createSequence(sequence);
    this.#saveSequence();
    this.restart();
  }

  // Replaces the sequence but keeps the timer running where it is.
  edit(changes) {
    const { run } = this;
    const oldIndex = this.index;
    const before = this.sequence.parts;
    this.sequence = createSequence({ ...this.sequence, ...changes });
    this.#saveSequence();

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

  updatePart(id, changes) {
    this.edit({ parts: this.sequence.parts.map((p) => (p.id === id ? { ...p, ...changes } : p)) });
  }

  // Puts a part right before another one, or last when beforeId is null.
  movePart(id, beforeId) {
    if (id === beforeId || !this.canMove(id) || (beforeId && !this.canMove(beforeId))) return;
    this.edit({ parts: reorder(this.sequence.parts, id, beforeId) });
  }

  // Moves one place left (-1) or right (1), for the keyboard.
  nudge(id, direction) {
    const { parts } = this.sequence;
    const other = neighbor(parts, id, direction);
    if (other && this.canMove(id) && this.canMove(other.id)) this.edit({ parts: swap(parts, id, other.id) });
  }

  /* ---------- internals ---------- */

  #replan() {
    this.plan = buildPlan(this.sequence, this.run.frozen);
    if (this.run.currentId === null) this.run.currentId = this.plan.segments[0]?.id ?? null;
  }

  #saveSequence() {
    this.storage.save("sequence", this.sequence);
  }

  #commit() {
    this.#replan();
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
    } else if (this.sequence.continueAtEnd) {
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
