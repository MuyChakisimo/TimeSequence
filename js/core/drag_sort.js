// Drag to reorder the [data-part] items of a list, sideways or up and down.
//   mouse: drag right away
//   touch: hold briefly, then drag (a swipe scrolls); with a handle, at once
//   keyboard: Alt + arrow on a focused item, or just the arrow on a handle
const HOLD_MS = 280;
const MOVE_PX = 6;
const EDGE_PX = 48;

const AXES = {
  x: { point: "clientX", start: "left", end: "right", size: "width", scroll: "scrollLeft", move: "translateX", back: "ArrowLeft", forward: "ArrowRight" },
  y: { point: "clientY", start: "top", end: "bottom", size: "height", scroll: "scrollTop", move: "translateY", back: "ArrowUp", forward: "ArrowDown" },
};

export function enableDragSort(list, { axis = "x", handle = null, findScroller = () => list, canMove = () => true, onDrop, onNudge }) {
  const ax = AXES[axis];
  let drag = null;
  let scroller = list;

  const items = () => [...list.querySelectorAll("[data-part]")];
  const movable = () => items().filter((el) => canMove(el.dataset.part));
  const grabbed = (target) => (!handle || target.closest(handle)) && target.closest("[data-part]");

  const clearMarks = () => list.querySelectorAll(".drop-before, .drop-after")
    .forEach((el) => el.classList.remove("drop-before", "drop-after"));

  function begin() {
    if (!canMove(drag.id)) return cancel();
    drag.active = true;
    drag.el.classList.add("is-dragging");
    drag.timer = setInterval(() => {
      const box = scroller.getBoundingClientRect();
      if (drag.at < box[ax.start] + EDGE_PX) scroller[ax.scroll] -= 10;
      else if (drag.at > box[ax.end] - EDGE_PX) scroller[ax.scroll] += 10;
      else return;
      update();
    }, 16);
    update();
  }

  function update() {
    const offset = drag.at - drag.from + scroller[ax.scroll] - drag.fromScroll;
    drag.el.style.transform = `${ax.move}(${offset}px)`;
    const others = movable().filter((el) => el !== drag.el);
    const before = others.find((el) => {
      const rect = el.getBoundingClientRect();
      return drag.at < rect[ax.start] + rect[ax.size] / 2;
    });
    clearMarks();
    if (before) before.classList.add("drop-before");
    else others.at(-1)?.classList.add("drop-after");
    drag.beforeId = before?.dataset.part ?? null;
  }

  function cancel() {
    if (!drag) return;
    clearTimeout(drag.hold);
    clearInterval(drag.timer);
    drag.el.classList.remove("is-dragging");
    drag.el.style.transform = "";
    clearMarks();
    drag = null;
  }

  list.addEventListener("pointerdown", (event) => {
    const el = grabbed(event.target);
    if (!el || event.button !== 0 || drag) return;
    scroller = findScroller();
    drag = {
      el, id: el.dataset.part, pointerId: event.pointerId, hold: null,
      waits: event.pointerType !== "mouse" && !handle,
      x: event.clientX, y: event.clientY,
      from: event[ax.point], at: event[ax.point], fromScroll: scroller[ax.scroll],
    };
    if (drag.waits) drag.hold = setTimeout(begin, HOLD_MS);
  });

  const onMove = (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    drag.at = event[ax.point];
    if (drag.active) return update();
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) <= MOVE_PX) return;
    if (drag.waits) cancel();
    else begin();
  };

  // Letting go after a drag also counts as a click on the item
  const ignoreClick = () => {
    const stop = (event) => event.stopPropagation();
    list.addEventListener("click", stop, { capture: true, once: true });
    setTimeout(() => list.removeEventListener("click", stop, { capture: true }));
  };

  const onUp = (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const { active, id, beforeId, el } = drag;
    const nextId = items()[items().indexOf(el) + 1]?.dataset.part ?? null;
    cancel();
    if (active) ignoreClick();
    if (active && beforeId !== nextId) onDrop(id, beforeId);
  };

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", cancel);
  list.addEventListener("touchmove", (event) => drag?.active && event.preventDefault(), { passive: false });
  list.addEventListener("contextmenu", (event) => drag && event.preventDefault());

  list.addEventListener("keydown", (event) => {
    const el = grabbed(event.target);
    if (!el || (!handle && !event.altKey) || ![ax.back, ax.forward].includes(event.key)) return;
    event.preventDefault();
    const id = el.dataset.part;
    onNudge(id, event.key === ax.back ? -1 : 1);
    const moved = list.querySelector(`[data-part="${CSS.escape(id)}"]`);
    (handle ? moved?.querySelector(handle) : moved)?.focus();
  });

  return {
    cancel,
    destroy() {
      cancel();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", cancel);
    },
  };
}
