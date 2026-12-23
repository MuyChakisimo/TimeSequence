import { h, slot } from "../core/dom.js";

export function setupProgressBar({ bus }) {
  const fill = h("div", { class: "progress-fill" });
  slot("progress").append(h("div", { class: "progress-track" }, fill));
  let shown = "";

  const render = ({ leftMs, durationMs, phase, status }) => {
    const full = phase === "over" && status !== "done";
    const share = full ? 1 : durationMs ? Math.max(0, Math.min(1, leftMs / durationMs)) : 0;
    const transform = `scaleX(${share.toFixed(4)})`;
    if (transform !== shown) fill.style.transform = shown = transform;
  };

  bus.on("change", render);
  bus.on("tick", render);
}
