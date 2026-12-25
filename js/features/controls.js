import { dropFocus, h, icon, slot } from "../core/dom.js";
import { confirmDialog } from "../core/dialog.js";
import { t } from "../core/i18n.js";

export function setupControls({ bus, engine }) {
  const button = (name, action, className = "") =>
    h("button", { class: `control ${className}`, type: "button", "aria-label": t(name), title: t(name), onclick: (event) => {
      dropFocus(event);
      action();
    } }, icon(name));

  const prev = button("prev", () => engine.prev());
  const play = button("play", () => engine.toggle(), "control-main");
  const next = button("next", () => engine.next());
  const stop = button("stop", async () => {
    const moment = engine.bookmark(); // the time while answering does not count
    if (await confirmDialog(t("confirmStop"), t("stop"))) engine.stop(moment);
  }, "control-stop");
  slot("controls").append(h("div", { class: "controls" }, prev, play, next, stop));

  bus.on("change", ({ status, plan }) => {
    const empty = !plan.segments.length;
    const name = status === "running" ? "pause" : "play";
    play.replaceChildren(icon(name));
    play.setAttribute("aria-label", t(name));
    play.title = t(name);
    play.disabled = prev.disabled = empty;
    stop.disabled = !engine.isActive;
    next.disabled = empty || status === "done";
  });

  // Space = play/pause, arrows = previous/next
  document.addEventListener("keydown", (event) => {
    if (event.repeat || document.querySelector("dialog[open]")) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest("button, input, select, textarea")) return;
    const action = { " ": "toggle", ArrowRight: "next", ArrowLeft: "prev" }[event.key];
    if (!action) return;
    event.preventDefault();
    engine[action]();
  });
}
