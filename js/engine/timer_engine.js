import { buildPlan, shareLive } from "./planner.js";
import { neighbor, reorder, swap } from "./reorder.js";
import { createSequence } from "./sequence.js";

// The one source of truth for the running timer.
//
// Time is stored as "when does this segment end", never as a counter, so the
// timer stays right after the device sleeps, the tab is throttled or the page
// reloads. The same goes for the whole sequence: `dueAt` is when it should end.
// Pauses, parts that run over, early finishes and +/- all move the parts still to
// come away from it, and the `live` ones take up the difference.
//
// It also keeps what really happened: `used` has the time spent on each part, without
// pauses, for the report.
//
// Emits: "change" when something other than time moved, "tick" on every
// beat of js/core/ticker.js, "run:ended" when a sequence that was running is over.
// status: idle | running | paused | done
// phase:  part | extra (time saved, at the end) | over (counting past the end)
// A `manual` part that reaches zero stays, in `overtime`, until next() or stop().
// An `up` part runs the same way; only what is shown changes (`countsUp`, `elapsedMs`).

const STALE_AFTER_MS = 2 * 60 * 60 * 1000;
const RESTART_GRACE_MS = 2000;
const MIN_EXTRA = 2; // seconds; less is only rounding

const freshRun = () => ({
  status: "idle",
  phase: "part",
  currentId: null,
  endsAt: 0,
  leftMs: 0,
  frozen: {}, // seconds given to each part that already started
  gaps: {}, // seconds of the automatic transitions, set when the sequence starts
  dueAt: 0,
  extra: 0,
  startedAt: 0,
  endedAt: 0,
  since: 0, // when the time now being counted began; 0 while paused
  pausedAt: 0,
  planned: {}, // seconds of each part when the sequence started
  used: {}, // id (or "extra") -> ms
});

export class TimerEngine {
  #justEnded = false;

  constructor({ bus, storage, now = Date.now, upgrade = (saved) => saved }) {
    this.bus = bus;
    this.storage = storage;
    this.now = now;
    this.sequence = createSequence(upgrade(storage.load("sequence")) || {});
    this.run = { ...freshRun(), ...storage.load("run") };
    if (this.isActive && !this.run.dueAt) this.#schedule(); // left running by an older version
    if (this.isActive && !this.run.startedAt) this.#beginRecord();
    this.#replan();
  }

  start() {
    this.#catchUp();
    // Left running or paused since an earlier day: begin fresh instead of counting on.
    const { status, endsAt, since, pausedAt } = this.run;
    const lastSeen = status === "paused" ? pausedAt || this.now() : Math.max(endsAt, since);
    if (this.isActive && this.now() - lastSeen > STALE_AFTER_MS) {
      this.#abandon(lastSeen); // nobody knows when it really ended
      this.restart();
    }
    else this.#commit();
    this.#saveSequence(); // it may have been upgraded
  }

  tick() {
    if (this.#catchUp()) this.#commit();
    else if (this.isActive) this.#replan(); // live parts change while someone runs over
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

  // Time saved that no live part can use
  get extraSeconds() {
    if (!this.isActive || this.run.phase === "over") return 0;
    return this.run.phase === "extra" ? this.run.extra : this.slack >= MIN_EXTRA ? this.slack : 0;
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
      overtime: this.isActive && isPart && Boolean(segment?.manual) && leftMs <= 0,
      segment,
      index,
      next,
      countsUp: isPart && run.status !== "done" && Boolean(segment?.up),
      durationMs,
      leftMs,
      elapsedMs: Math.max(0, durationMs - leftMs),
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
        this.#record(this.now());
        run.since = 0;
        run.pausedAt = this.now();
        run.leftMs = run.endsAt - this.now();
        run.status = "paused";
      }
    } else if (run.status === "paused") {
      this.#absorb();
      run.endsAt = this.now() + run.leftMs;
      run.since = this.now();
      run.status = "running";
    } else {
      if (run.status === "done") this.run = freshRun();
      this.#replan();
      this.#schedule();
      this.run.status = "running";
      this.#beginRecord();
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
      const finished = (this.snapshot().overtime || plan.segments[index].up) && !plan.segments[index + 1];
      if (run.phase === "part" && !finished) {
        this.#advance(this.now());
        this.#catchUp(); // past live parts with no time left
      } else this.#finish(this.now());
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
      this.#record(this.now());
      const { leftMs, durationMs } = this.snapshot();
      const justBegan = run.phase === "part" && run.status !== "done" && durationMs - leftMs < RESTART_GRACE_MS;
      const target = plan.segments[justBegan ? Math.max(0, index - 1) : index];
      if (run.status === "done") {
        run.status = "paused";
        run.pausedAt = this.now();
      }
      run.phase = "part";
      run.currentId = target.id;
      const { parts } = this.sequence;
      const from = parts.findIndex((part) => part.id === target.id);
      for (const part of parts.slice(from)) delete run.frozen[part.id];
      this.#replan(this.now(), { from, leftMs: 0 });
      // Going back to a live part that had no time left gives it its own again
      this.#enter(target.id, this.now(), this.plan.times.get(target.id) || parts[from].seconds);
    }
    this.#commit();
  }

  // This very moment, to stop at it later (after asking).
  bookmark() {
    if (this.#catchUp()) this.#commit(); // it may have ended this very instant
    return { at: this.now(), run: structuredClone(this.run) };
  }

  // Ends the whole sequence, now or at a bookmark. It stays on screen, and play
  // begins it again.
  stop({ at, run } = this.bookmark()) {
    if (!this.isActive) return;
    this.run = run;
    this.#finish(at);
    this.run.phase = "part";
    this.#commit();
  }

  restart() {
    this.#abandon();
    this.run = freshRun();
    this.#replan();
    this.#commit();
  }

  // Adds or removes time on the current segment or one still to come.
  // False if it can't be done.
  canAdjust(deltaSec, id = this.run.currentId) {
    const { segment, index, phase, status, leftMs, plan, overtime } = this.snapshot();
    const at = plan.segments.findIndex((s) => s.id === id);
    if (at < 0 || phase !== "part" || status === "done" || (this.isActive && at < index)) return false;
    if (plan.segments[at].up && plan.segments[at].kind === "gap") return false; // it has no time of its own
    if (overtime && id === segment.id) return deltaSec >= 0;
    const nowMs = id === segment.id ? leftMs : plan.segments[at].seconds * 1000;
    const after = nowMs + deltaSec * 1000;
    return after > 0 || (after === 0 && Boolean(plan.segments[at].up)); // nothing has to be set aside for those
  }

  adjust(deltaSec, id = this.run.currentId) {
    if (!this.canAdjust(deltaSec, id)) return false;
    const shown = this.plan.times.get(id);
    const part = this.sequence.parts.find((p) => p.id === id);
    let seconds = shown + deltaSec;
    if (this.isActive && part.live && id !== this.run.currentId) {
      // It stays automatic: the end moves with it, and its own length keeps the same
      // proportion, so it goes on giving time to whoever runs over.
      seconds = shown ? Math.max(1, Math.round((part.seconds * seconds) / shown)) : part.seconds;
      this.run.dueAt += (deltaSec - this.slack) * 1000;
    }
    this.updatePart(id, { seconds, auto: false });
    return true;
  }

  /* ---------- editing ---------- */

  load(sequence) {
    this.#abandon();
    this.sequence = createSequence(sequence);
    this.#saveSequence();
    this.restart();
  }

  // Replaces the sequence but keeps the timer running where it is.
  edit(changes) {
    const { run } = this;
    this.#record(this.now());
    const oldIndex = this.index;
    const before = this.sequence.parts;
    const limitBefore = this.sequence.limitSec;
    const leftBefore = this.isActive ? this.#remainingMs() : 0;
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
    if (this.isActive) this.#reschedule(leftBefore, limitBefore);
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

  // Works out the time of every part. While active, the live parts from position
  // `from` on share what is left until dueAt at time `at`.
  #replan(at = this.now(), { from = this.#position + 1, leftMs = this.#currentLeftMs(at) } = {}) {
    const { run, sequence } = this;
    const times = {};
    if (run.status !== "idle") {
      for (const part of sequence.parts) if (part.auto && part.id in run.gaps) times[part.id] = run.gaps[part.id];
      Object.assign(times, run.frozen);
    }
    this.slack = 0;
    if (this.isActive && run.phase === "part") {
      const ahead = sequence.parts.slice(from);
      const live = ahead.filter((part) => part.live);
      const others = ahead.filter((part) => !part.live)
        .reduce((total, part) => total + (part.auto ? (times[part.id] ?? 0) : part.seconds), 0);
      const room = Math.round((run.dueAt - at - leftMs) / 1000) - others;
      const shares = shareLive(live, room);
      Object.assign(times, shares);
      this.slack = room - Object.values(shares).reduce((total, seconds) => total + seconds, 0);
    }
    this.plan = buildPlan(sequence, times);
    if (run.currentId === null) run.currentId = this.plan.segments[0]?.id ?? null;
  }

  get #position() {
    return this.sequence.parts.findIndex((part) => part.id === this.run.currentId);
  }

  #currentLeftMs(at) {
    const { status, endsAt, leftMs } = this.run;
    return Math.max(0, status === "running" ? endsAt - at : leftMs);
  }

  #remainingMs() {
    const ahead = this.plan.segments.slice(this.index + 1);
    return this.#currentLeftMs(this.now()) + ahead.reduce((total, segment) => total + segment.seconds * 1000, 0);
  }

  // Decides when the sequence should end, going by the plan from the current part on.
  #schedule() {
    const { run } = this;
    this.plan = buildPlan(this.sequence, run.frozen);
    this.#setGaps();
    const left = this.isActive ? this.#remainingMs()
      : this.plan.segments.slice(Math.max(0, this.index)).reduce((total, segment) => total + segment.seconds * 1000, 0);
    run.dueAt = this.now() + left;
  }

  #setGaps() {
    const { times } = buildPlan(this.sequence, this.run.frozen);
    this.run.gaps = Object.fromEntries(this.sequence.parts.filter((part) => part.auto).map((part) => [part.id, times.get(part.id)]));
  }

  // After an edit: live parts make up for it, or else the open transitions. What
  // is left over moves the end.
  #reschedule(leftBefore, limitBefore) {
    const { run, sequence } = this;
    const hasLive = sequence.parts.slice(this.#position + 1).some((part) => part.live);
    if (hasLive) for (const part of sequence.parts) if (part.auto) run.gaps[part.id] ??= part.seconds || 60;
    if (!hasLive) this.#setGaps();
    this.#replan();
    if (!hasLive) run.dueAt += this.#remainingMs() - leftBefore;
    else if (limitBefore && sequence.limitSec) run.dueAt += (sequence.limitSec - limitBefore) * 1000;
  }

  // On resuming a live part: it gives up what the live parts after it could not.
  #absorb() {
    this.#replan();
    const { run } = this;
    const part = this.sequence.parts[this.#position];
    if (!part?.live || run.phase !== "part" || this.slack >= 0) return;
    const spare = Math.floor(run.leftMs / 1000) - 1;
    const cut = Math.max(0, Math.min(-this.slack, spare));
    run.frozen[part.id] -= cut;
    run.leftMs -= cut * 1000;
  }

  #beginRecord() {
    const { run, plan } = this;
    run.startedAt = this.now();
    run.since = run.status === "running" ? this.now() : 0;
    run.planned = Object.fromEntries((plan ?? buildPlan(this.sequence)).times);
    run.used = {};
  }

  // Adds the time since the last record to the part on screen.
  #record(at) {
    const { run } = this;
    if (!run.since) return;
    const id = run.phase === "extra" ? "extra" : run.currentId;
    run.used[id] = (run.used[id] ?? 0) + Math.max(0, at - run.since);
    run.since = at;
  }

  #finish(at) {
    const { run } = this;
    this.#record(at);
    run.since = 0;
    run.endedAt = at;
    run.status = "done";
    this.#justEnded = true;
  }

  // Cleared, replaced or forgotten while still active
  #abandon(at = this.now()) {
    if (!this.isActive) return;
    this.#finish(at);
    this.#announceEnd(true);
  }

  #announceEnd(replaced) {
    this.#justEnded = false;
    this.bus.emit("run:ended", { sequence: this.sequence, run: structuredClone(this.run), replaced });
  }

  #saveSequence() {
    this.storage.save("sequence", this.sequence);
  }

  #commit() {
    this.#replan();
    this.storage.save("run", this.run);
    this.bus.emit("change", this.snapshot());
    if (this.#justEnded) this.#announceEnd(false);
  }

  // Begins a segment at time `at`, fixing its length from here on.
  #enter(id, at, seconds = this.plan.times.get(id)) {
    this.run.currentId = id;
    this.run.frozen[id] = seconds;
    this.run.leftMs = seconds * 1000;
    this.run.endsAt = at + this.run.leftMs;
  }

  #advance(at) {
    const { run } = this;
    this.#record(at);
    if (run.phase === "part") this.#replan(at, { leftMs: 0 });
    const following = run.phase === "part" ? this.plan.segments[this.index + 1] : null;

    if (following) {
      this.#enter(following.id, at);
      this.#replan(at);
    } else if (run.phase === "part" && this.extraSeconds > 0) {
      run.extra = this.extraSeconds;
      run.phase = "extra";
      run.leftMs = run.extra * 1000;
      run.endsAt = at + run.leftMs;
    } else if (this.sequence.continueAtEnd) {
      run.phase = "over";
      run.leftMs = 0;
      run.endsAt = at;
    } else {
      this.#finish(at);
    }
  }

  // A manual part waits for Next
  get #waits() {
    return this.run.phase === "part" && Boolean(this.sequence.parts[this.#position]?.manual);
  }

  // Moves through every segment that has already ended. True if any did.
  #catchUp() {
    let moved = false;
    while (this.run.status === "running" && this.run.phase !== "over" && !this.#waits && this.now() >= this.run.endsAt) {
      this.#advance(Math.max(this.run.endsAt, this.run.since)); // no longer manual while over: it ends now
      moved = true;
    }
    return moved;
  }
}
