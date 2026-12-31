// Drag to reorder the [data-part] items of a list, sideways or up and down.
//   mouse: drag right away
//   touch: hold briefly, then drag (a swipe scrolls); with a handle, at once
//   keyboard: Alt + arrow on a focused item, or just the arrow on a handle
//
// To stay smooth, everything is measured once when the drag begins. After that only
// transforms change, once per frame (.is-sorting in styles/features/sequence.css slides the others).
const HOLD_MS = 280;
const MOVE_PX = 6;
const EDGE_PX = 48;
const SCROLL_SPEED = 0.7; // px per ms, near an edge
const SETTLE = { duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)" };

const AXES = {
  x: { point: "clientX", start: "left", end: "right", scroll: "scrollLeft", whole: "scrollWidth", visible: "clientWidth", move: "translateX", back: "ArrowLeft", forward: "ArrowRight" },
  y: { point: "clientY", start: "top", end: "bottom", scroll: "scrollTop", whole: "scrollHeight", visible: "clientHeight", move: "translateY", back: "ArrowUp", forward: "ArrowDown" },
};

// canDrag() is asked before anything else: while it says no, touches only scroll.
// arrange(id, beforeId) gives the ids in the order that dropping there would leave.
export function enableDragSort(list, { axis = "x", handle = null, findScroller = () => list, canDrag = () => true, arrange, onDrop, onNudge }) {
  const ax = AXES[axis];
  let drag = null;
  let scroller = list;

  const items = () => [...list.querySelectorAll("[data-part]")];
  const grabbed = (target) => (!handle || target.closest(handle)) && target.closest("[data-part]");

  const shift = (el, px) => (el.style.transform = px ? `${ax.move}(${px}px)` : "");

  function begin() {
    const scroll = scroller[ax.scroll];
    const slots = items().map((el) => {
      const rect = el.getBoundingClientRect();
      return { el, id: el.dataset.part, start: rect[ax.start] + scroll, end: rect[ax.end] + scroll, shift: 0 };
    });
    const own = slots.findIndex((slot) => slot.el === drag.el);
    const box = scroller.getBoundingClientRect();
    Object.assign(drag, {
      active: true,
      slots,
      others: slots.filter((slot) => slot.el !== drag.el),
      nextId: slots[own + 1]?.id ?? null,
      top: box[ax.start], bottom: box[ax.end],
      maxScroll: Math.max(0, scroller[ax.whole] - scroller[ax.visible]),
    });
    list.classList.add("is-sorting");
    drag.el.classList.add("is-dragging");
    drag.time = performance.now();
    drag.frame = requestAnimationFrame(onFrame);
    place();
  }

  function onFrame(now) {
    if (!drag?.active) return;
    const elapsed = Math.min(50, Math.max(0, now - drag.time));
    drag.time = now;
    const way = drag.at < drag.top + EDGE_PX ? -1 : drag.at > drag.bottom - EDGE_PX ? 1 : 0;
    if (way) {
      const to = Math.min(drag.maxScroll, Math.max(0, scroller[ax.scroll] + way * elapsed * SCROLL_SPEED));
      if (Math.abs(to - scroller[ax.scroll]) >= 1) scroller[ax.scroll] = to;
    }
    place();
    drag.frame = requestAnimationFrame(onFrame);
  }

  // Puts the item under the pointer and makes room for it
  function place() {
    const scroll = scroller[ax.scroll];
    const offset = drag.at - drag.from + scroll - drag.fromScroll;
    if (offset === drag.offset) return;
    drag.offset = offset;
    shift(drag.el, offset);
    const at = drag.at + scroll;
    const found = drag.others.findIndex((slot) => at < (slot.start + slot.end) / 2);
    const target = found < 0 ? drag.others.length : found;
    const beforeId = drag.others[target]?.id ?? null;
    if (beforeId === drag.beforeId) return;
    drag.beforeId = beforeId;
    makeRoom();
  }

  // Slides the others to where they would be after dropping here
  function makeRoom() {
    const { slots, id, beforeId } = drag;
    let start = slots[0].start;
    arrange(id, beforeId).map((key) => slots.find((slot) => slot.id === key)).forEach((slot, i) => {
      if (!slot) return;
      const px = Math.round(start - slot.start);
      if (slot.el !== drag.el && px !== slot.shift) shift(slot.el, (slot.shift = px));
      start += slot.end - slot.start + (i + 1 < slots.length ? slots[i + 1].start - slots[i].end : 0);
    });
  }

  function cancel() {
    if (!drag) return;
    clearTimeout(drag.hold);
    cancelAnimationFrame(drag.frame);
    list.classList.remove("is-sorting");
    drag.el.classList.remove("is-dragging");
    shift(drag.el, 0);
    drag.slots?.forEach((slot) => shift(slot.el, 0));
    drag = null;
  }

  // Runs a change of the list and glides every item from where it was seen to its new place
  function settle(change) {
    const seen = new Map(items().map((el) => [el.dataset.part, el.getBoundingClientRect()[ax.start]]));
    change();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const moves = items().map((el) => [el, seen.get(el.dataset.part) - el.getBoundingClientRect()[ax.start]]);
    for (const [el, px] of moves) if (Math.abs(px) >= 1) el.animate([{ transform: `${ax.move}(${px}px)` }, { transform: "none" }], SETTLE);
  }

  list.addEventListener("pointerdown", (event) => {
    const el = grabbed(event.target);
    if (!el || event.button !== 0 || drag || !canDrag()) return;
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
    if (drag.active) return; // shown on the next frame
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
    if (!drag.active) return cancel();
    place();
    const { id, beforeId, nextId } = drag;
    ignoreClick();
    settle(() => {
      cancel();
      if (beforeId !== nextId) onDrop(id, beforeId);
    });
  };

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", cancel);
  // Browsers wait for this listener before they scroll, so it is there only when needed
  const holdScroll = (event) => drag?.active && event.preventDefault();
  const listen = () => {
    list.removeEventListener("touchmove", holdScroll);
    if (canDrag()) list.addEventListener("touchmove", holdScroll, { passive: false });
  };
  listen();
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
    refresh: listen, // canDrag() may have changed
    destroy() {
      cancel();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", cancel);
    },
  };
}
