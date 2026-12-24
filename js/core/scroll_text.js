import { h } from "./dom.js";

// One line of text. If it doesn't fit, it ends in "…" and a tap slides it along
// to show the rest, waits a moment, and brings it back.
const SPEED = 45; // px per second
const PAUSE_MS = 1500;
const BACK_MS = 350;

export function scrollText(className, text) {
  const inner = h("span", {}, text);
  const box = h("span", { class: `scroll-text ${className}`, onclick: slide }, inner);

  function slide() {
    const hidden = box.scrollWidth - box.clientWidth;
    if (hidden <= 0 || inner.getAnimations().length) return;
    const out = Math.max(600, (hidden / SPEED) * 1000);
    const duration = out + PAUSE_MS + BACK_MS;
    const end = `translateX(${-hidden}px)`;
    box.classList.add("is-sliding");
    inner.animate([
      { transform: "none" },
      { transform: end, offset: out / duration },
      { transform: end, offset: (out + PAUSE_MS) / duration },
      { transform: "none" },
    ], duration).onfinish = () => box.classList.remove("is-sliding");
  }

  return box;
}
