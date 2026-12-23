import { h, icon, slot } from "../core/dom.js";
import { openDialog } from "../core/dialog.js";
import { language, t } from "../core/i18n.js";
import { formatClock, formatDuration } from "../core/time.js";

const STEPS = [30, 60, 300]; // seconds

// The +/- button: adds or removes time on whatever is on screen now.
// Only the loaded sequence changes, not the saved one.
export function setupAdjustTime({ bus, engine }) {
  const open = () => {
    const title = h("p", { class: "adjust-title" });
    const time = h("p", { class: "adjust-time" });
    const ends = h("p", { class: "hint" });
    const step = (seconds) => h("button", {
      class: "button", type: "button", "data-step": seconds, onclick: () => engine.adjust(seconds),
    }, `${seconds < 0 ? "−" : "+"}${formatDuration(Math.abs(seconds))}`);
    const buttons = [...STEPS.map((s) => step(-s)), ...STEPS.map((s) => step(s))];

    const render = () => {
      const { segment, leftMs, totalLeftMs, phase, status } = engine.snapshot();
      const usable = segment && phase === "part" && status !== "done";
      title.textContent = !usable ? t("nothingToAdjust") : segment.kind === "gap" ? t("transition") : segment.title || t("untitled");
      time.textContent = usable ? formatDuration(Math.ceil(leftMs / 1000)) : "";
      ends.textContent = usable ? `${t("ends")} ${formatClock(Date.now() + totalLeftMs, language)}` : "";
      buttons.forEach((button) => (button.disabled = !engine.canAdjust(Number(button.dataset.step))));
    };

    const stop = [bus.on("change", render), bus.on("tick", render)];
    openDialog({
      title: t("adjustTime"),
      className: "dialog-small",
      onClose: () => stop.forEach((off) => off()),
      body: h("div", { class: "adjust" }, title, time, h("div", { class: "adjust-steps" }, buttons), ends),
    });
    render();
  };

  const button = h("button", {
    class: "icon-button", type: "button", "aria-label": t("adjustTime"), title: t("adjustTime"), onclick: open,
  }, icon("plusminus"));
  slot("add").append(button);
  bus.on("change", ({ segment, phase, status }) => {
    button.disabled = !segment || phase !== "part" || status === "done";
  });
}
