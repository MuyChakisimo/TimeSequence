import { dropFocus, h, icon, setText, slot } from "../core/dom.js";
import { confirmDialog } from "../core/dialog.js";
import { t } from "../core/i18n.js";
import { formatDuration, formatSigned } from "../core/time.js";
import { enableDragSort } from "../core/drag_sort.js";
import { reorder } from "../engine/reorder.js";

// The row of boxes above the timer. Boxes are kept between changes and only
// redone when their own content changes, so the buttons respond at once.
// A click selects a box for the +/- button ("segment:select").
export function setupSequenceStrip({ bus, engine }) {
  const root = slot("sequence");
  const name = h("p", { class: "strip-name" });
  const track = h("ol", { class: "strip-track" });
  const clear = h("button", { class: "strip-clear", type: "button", title: t("clearSequence"), "aria-label": t("clearSequence"), onclick: async () => {
    if (engine.isActive && !(await confirmDialog(t("confirmClear"), t("clear")))) return;
    engine.load({});
  } }, icon("close"), t("clear"));
  root.append(h("div", { class: "strip-heading" }, name, clear), track);
  let boxes = new Map(); // segment id -> { key, li, button, state }
  let shownId = null;
  let selectedId = null;

  const drag = enableDragSort(track, {
    canDrag: () => !engine.isLocked,
    arrange: (id, beforeId) => reorder(engine.sequence.parts, id, beforeId).map((part) => part.id),
    onDrop: (id, beforeId) => engine.movePart(id, beforeId),
    onNudge: (id, direction) => engine.nudge(id, direction),
  });

  const mark = (name) => h("small", {}, icon(name), h("span", { class: "visually-hidden" }, name));

  const createBox = ({ id, kind, title, color, live, manual }) => {
    const time = h("span", {});
    const result = h("span", { class: "strip-result" }); // once played
    const button = kind === "gap"
      ? h("button", { type: "button", class: "strip-gap", "data-part": id, title: title || t("transition") },
          h("span", { class: title ? "strip-title" : "visually-hidden" }, title || t("transition")),
          h("span", { class: "strip-time" }, manual ? icon("transition") : time, result))
      : h("button", { type: "button", class: `strip-box color-${color}`, "data-part": id, title },
          h("span", { class: "strip-title" }, title || t("untitled")),
          h("span", { class: "strip-time" }, time, live && mark("auto"), manual && mark("manual"), result));
    return { button, time, result, li: h("li", {}, button), state: null };
  };

  const select = (id) => {
    selectedId = id;
    for (const [boxId, { button }] of boxes) {
      button.classList.toggle("is-selected", boxId === id);
      button.setAttribute("aria-pressed", String(boxId === id));
    }
    bus.emit("segment:select", id);
  };

  track.addEventListener("click", (event) => {
    dropFocus(event);
    const id = event.target.closest("[data-part]")?.dataset.part;
    if (id && engine.canAdjust(0, id)) select(id === selectedId ? null : id);
  });

  const setState = (box, state) => {
    if (box.state === state) return;
    box.button.classList.toggle("is-done", state === "done");
    box.button.classList.toggle("is-current", state === "current");
    if (state === "current") box.button.setAttribute("aria-current", "step");
    else box.button.removeAttribute("aria-current");
    box.state = state;
  };

  const extraBox = (seconds, isCurrent) =>
    h("li", { class: `strip-extra ${isCurrent ? "is-current" : ""}` },
      h("span", { class: "strip-title" }, t("extraTime")),
      h("span", { class: "strip-time" }, `+${formatDuration(seconds)}`));

  const showCurrent = () => {
    const target = track.querySelector(".is-current")?.closest("li");
    if (!target) return;
    track.scrollTo({
      left: target.offsetLeft - (track.clientWidth - target.offsetWidth) / 2,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  };

  // Live parts lose time second by second while someone runs over
  bus.on("tick", ({ plan }) => {
    for (const { id, live, seconds } of plan.segments) if (live && boxes.get(id)?.state !== "done") setText(boxes.get(id).time, formatDuration(seconds));
  });

  bus.on("change", ({ plan, index, status, phase, extraSeconds, sequence }) => {
    drag.cancel();
    drag.refresh();
    track.classList.toggle("is-locked", engine.isLocked);
    root.hidden = !plan.segments.length;
    name.textContent = sequence.name || t("untitled");

    const allDone = phase !== "part" || status === "done";
    const kept = boxes;
    boxes = new Map();
    const row = plan.segments.map((segment, i) => {
      const key = [segment.kind, segment.title, segment.color, segment.live, segment.manual].join("|");
      let box = kept.get(segment.id);
      if (box?.key !== key) box = { ...createBox(segment), key };
      const isDone = allDone || i < index;
      const took = isDone && engine.resultOf(segment.id);
      setText(box.time, formatDuration(took ? took.planned : segment.seconds));
      setText(box.result, !took ? "" : segment.up ? `(${formatDuration(took.used)})`
        : `(${formatDuration(took.used)}) [${formatSigned(took.used - took.planned)}]`);
      setState(box, isDone ? "done" : i === index ? "current" : "ahead");
      boxes.set(segment.id, box);
      return box.li;
    });
    if (extraSeconds) row.push(extraBox(extraSeconds, phase === "extra"));

    if (row.length !== track.children.length || row.some((li, i) => li !== track.children[i])) {
      const scroll = track.scrollLeft;
      track.replaceChildren(...row);
      track.scrollLeft = scroll;
    }

    // Played, removed or cleared: nothing to select any more
    select(selectedId && engine.canAdjust(0, selectedId) ? selectedId : null);

    const id = `${phase}:${plan.segments[index]?.id}`;
    if (id !== shownId) showCurrent();
    shownId = id;
  });
}
