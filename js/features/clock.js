import { h, slot } from "../core/dom.js";
import { language, t } from "../core/i18n.js";
import { formatClock, formatDuration, timeOnDay } from "../core/time.js";

const HALF_DAY_MS = 12 * 60 * 60 * 1000;

// Real time, time left, and when everything will end. With a start time set,
// it also says how late or early the meeting is running.
export function setupClock({ bus, engine }) {
  const cell = (label) => {
    const value = h("strong", {});
    const note = h("em", {});
    return { value, note, el: h("div", { class: "clock-cell" }, h("span", {}, t(label)), value, note) };
  };
  const now = cell("now");
  const left = cell("left");
  const ends = cell("ends");
  slot("clock").append(now.el, left.el, ends.el);

  const set = (el, text) => {
    if (el.textContent !== text) el.textContent = text;
  };

  const render = () => {
    const { status, totalLeftMs, plan, sequence } = engine.snapshot();
    const time = Date.now();
    set(now.value, formatClock(time, language));
    const active = plan.segments.length > 0 && status !== "done";
    left.el.hidden = ends.el.hidden = !active;
    if (!active) return;

    set(left.value, formatDuration(Math.ceil(totalLeftMs / 1000)));
    const planned = timeOnDay(sequence.startTime, time);
    const begins = status === "idle" && planned ? Math.max(planned, time) : time;
    const end = begins + totalLeftMs;
    set(ends.value, formatClock(end, language));

    let note = "";
    let tone = "";
    if (planned && Math.abs(time - planned) < HALF_DAY_MS) {
      const target = planned + (sequence.limitSec || plan.total) * 1000;
      const minutes = Math.round((end - target) / 60_000);
      note = minutes > 0 ? t("late", { min: minutes }) : minutes < 0 ? t("early", { min: -minutes }) : t("onTime");
      tone = minutes > 0 ? "late" : "good";
    }
    set(ends.note, note);
    ends.note.dataset.tone = tone;
  };

  bus.on("change", render);
  setInterval(render, 1000);
}
