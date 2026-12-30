import { h, slot } from "../core/dom.js";

const DRIFT_MS = 100;

// The bar empties, or fills if the part counts up, with one animation per part. The browser moves it at the
// screen's own rate (60 times a second or more), without running any code here.
export function setupProgressBar({ bus }) {
  const fill = h("div", { class: "progress-fill" });
  slot("progress").append(h("div", { class: "progress-track" }, fill));
  let animation = null;
  let length = 0; // of the animation
  let duration = 0; // of the part it shows
  let fills = false;

  const isOnTime = (leftMs, durationMs, countsUp) =>
    animation && fills === countsUp && duration === durationMs && Math.abs(length - animation.currentTime - leftMs) < DRIFT_MS;

  const render = ({ leftMs, durationMs, phase, status, overtime, countsUp }) => {
    const full = overtime || (phase === "over" && status !== "done");
    const share = full ? 1 : durationMs ? Math.max(0, Math.min(1, leftMs / durationMs)) : 0;
    const moving = status === "running" && !full && share > 0;
    if (moving && isOnTime(leftMs, durationMs, countsUp)) return;
    const from = countsUp && !full ? 1 - share : share;

    animation?.cancel();
    animation = null;
    fill.style.transform = `scaleX(${from.toFixed(4)})`;
    if (!moving) return;
    length = leftMs;
    duration = durationMs;
    fills = countsUp;
    animation = fill.animate({ transform: [`scaleX(${from})`, `scaleX(${countsUp ? 1 : 0})`] }, { duration: leftMs, fill: "forwards" });
  };

  bus.on("change", render);
  bus.on("tick", render); // corrects it after the device sleeps
}
