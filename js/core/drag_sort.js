// Drag to reorder the [data-part] items in a horizontal, scrollable list.
//   mouse: drag right away     touch: hold briefly, then drag (a swipe scrolls)
//   keyboard: Alt + left/right arrow on a focused item
const HOLD_MS = 280;
const MOVE_PX = 6;
const EDGE_PX = 48;

export function enableDragSort(track, { canMove, onDrop, onTap }) {
  let drag = null;
  let suppressClick = false;

  const items = () => [...track.querySelectorAll("[data-part]")];
  const movable = () => items().filter((el) => canMove(el.dataset.part));

  const clearMarks = () => track.querySelectorAll(".drop-before, .drop-after")
    .forEach((el) => el.classList.remove("drop-before", "drop-after"));

  function begin() {
    if (!canMove(drag.id)) return cancel();
    drag.active = true;
    drag.el.classList.add("is-dragging");
    track.setPointerCapture?.(drag.pointerId);
    drag.scroller = setInterval(() => {
      const { left, right } = track.getBoundingClientRect();
      if (drag.x < left + EDGE_PX) track.scrollLeft -= 10;
      else if (drag.x > right - EDGE_PX) track.scrollLeft += 10;
      else return;
      update();
    }, 16);
    update();
  }

  function update() {
    const offset = drag.x - drag.startX + track.scrollLeft - drag.startScroll;
    drag.el.style.transform = `translateX(${offset}px)`;
    const others = movable().filter((el) => el !== drag.el);
    const before = others.find((el) => {
      const rect = el.getBoundingClientRect();
      return drag.x < rect.left + rect.width / 2;
    });
    clearMarks();
    if (before) before.classList.add("drop-before");
    else others.at(-1)?.classList.add("drop-after");
    drag.beforeId = before?.dataset.part ?? null;
  }

  function cancel() {
    if (!drag) return;
    clearTimeout(drag.hold);
    clearInterval(drag.scroller);
    drag.el.classList.remove("is-dragging");
    drag.el.style.transform = "";
    clearMarks();
    drag = null;
  }

  track.addEventListener("pointerdown", (event) => {
    const el = event.target.closest("[data-part]");
    suppressClick = false;
    if (!el || event.button !== 0 || drag) return;
    drag = {
      el, id: el.dataset.part, pointerId: event.pointerId, touch: event.pointerType !== "mouse",
      startX: event.clientX, startY: event.clientY, x: event.clientX, startScroll: track.scrollLeft,
    };
    if (drag.touch) drag.hold = setTimeout(begin, HOLD_MS);
  });

  window.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    drag.x = event.clientX;
    if (drag.active) return update();
    const moved = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > MOVE_PX;
    if (moved && drag.touch) cancel();
    else if (moved) begin();
  });

  window.addEventListener("pointerup", (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const { active, id, beforeId, el } = drag;
    const nextId = items()[items().indexOf(el) + 1]?.dataset.part ?? null;
    cancel();
    if (!active) return;
    suppressClick = true;
    if (beforeId !== nextId) onDrop(id, beforeId);
  });

  window.addEventListener("pointercancel", cancel);
  track.addEventListener("touchmove", (event) => drag?.active && event.preventDefault(), { passive: false });
  track.addEventListener("contextmenu", (event) => drag && event.preventDefault());

  track.addEventListener("click", (event) => {
    const el = event.target.closest("[data-part]");
    if (el && !suppressClick) onTap(el.dataset.part);
    suppressClick = false;
  });

  track.addEventListener("keydown", (event) => {
    const el = event.target.closest("[data-part]");
    if (!el || !event.altKey || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    const list = items();
    const at = list.indexOf(el);
    const id = el.dataset.part;
    if (event.key === "ArrowLeft" && at > 0) onDrop(id, list[at - 1].dataset.part);
    if (event.key === "ArrowRight" && at < list.length - 1) onDrop(id, list[at + 2]?.dataset.part ?? null);
    track.querySelector(`[data-part="${CSS.escape(id)}"]`)?.focus();
  });

  return { cancel };
}
