import { h, setText, slot } from "../core/dom.js";
import { t } from "../core/i18n.js";
import { formatClock, formatDuration, timeOnDay } from "../core/time.js";

const HALF_DAY_MS = 12 * 60 * 60 * 1000;

// Real time, time left, and when everything will end. With a start time set,
// it also says how late or early the meeting is running.
export function setupClock({ bus }) {
  const cell = (label) => {
    const value = h("strong", {});
    const note = h("em", {});
    return { value, note, el: h("div", { class: "clock-cell" }, h("span", {}, t(label)), value, note) };
  };
  const now = cell("now");
  const left = cell("left");
  const ends = cell("ends");
  slot("clock").append(now.el, left.el, ends.el);

  const render = ({ status, totalLeftMs, plan, sequence }) => {
    const time = Date.now();
    setText(now.value, formatClock(time));
    const active = plan.segments.length > 0 && status !== "done";
    left.el.hidden = ends.el.hidden = !active;
    if (!active) return;

    setText(left.value, formatDuration(Math.ceil(totalLeftMs / 1000)));
    const planned = timeOnDay(sequence.startTime, time);
    const begins = status === "idle" && planned ? Math.max(planned, time) : time;
    const end = begins + totalLeftMs;
    setText(ends.value, formatClock(end));
  };

  bus.on("change", render);
  bus.on("tick", render);
}
