import { h, slot } from "../core/dom.js";

const DRIFT_MS = 100;

// The bar empties with one animation per part. The browser moves it at the
// screen's own rate (60 times a second or more), without running any code here.
export function setupProgressBar({ bus }) {
  const fill = h("div", { class: "progress-fill" });
  const track = h("div", { class: "progress-track" }, fill);
  slot("progress").append(track);
  let animation = null;
  let length = 0; // of the animation
  let duration = 0; // of the part it shows

  const isOnTime = (leftMs, durationMs) =>
    animation && duration === durationMs && Math.abs(length - animation.currentTime - leftMs) < DRIFT_MS;

  const render = ({ leftMs, durationMs, phase, status, overtime, countsUp }) => {
    track.classList.toggle("is-off", countsUp); // nothing to compare with; its place stays, so the timer doesn't jump
    const full = overtime || (phase === "over" && status !== "done");
    const share = full ? 1 : durationMs ? Math.max(0, Math.min(1, leftMs / durationMs)) : 0;
    const moving = status === "running" && !countsUp && !full && share > 0;
    if (moving && isOnTime(leftMs, durationMs)) return;

    animation?.cancel();
    animation = null;
    fill.style.transform = `scaleX(${share.toFixed(4)})`;
    if (!moving) return;
    length = leftMs;
    duration = durationMs;
    animation = fill.animate({ transform: [`scaleX(${share})`, "scaleX(0)"] }, { duration: leftMs, fill: "forwards" });
  };

  bus.on("change", render);
  bus.on("tick", render); // corrects it after the device sleeps
}
