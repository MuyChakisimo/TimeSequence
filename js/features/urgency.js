import { getLevel } from "../engine/level.js";

// Sets data-level (color) and data-flash on the page. Colors and the flashing
// itself are in styles/features/urgency.css. No sound, on purpose.
export function setupUrgency({ bus }) {
  const root = document.documentElement;
  const render = (state) => {
    const level = getLevel(state);
    const flash = state.status !== "running" ? "off"
      : state.overtime && !state.countsUp ? "slow"
      : level === "over" || (level === "danger" && state.leftMs <= 10_000) ? "fast"
      : level === "danger" ? "slow" : "off";
    if (root.dataset.level !== level) root.dataset.level = level;
    if (root.dataset.flash !== flash) root.dataset.flash = flash;
  };
  bus.on("change", render);
  bus.on("tick", render);
}
