import { dropFocus, h, icon, slot } from "../core/dom.js";
import { confirmDialog } from "../core/dialog.js";
import { t } from "../core/i18n.js";

// The main button plays; then it stops a sequence, or pauses a simple timer.
export function setupControls({ bus, engine }) {
  const button = (name, action, className = "") =>
    h("button", { class: `control ${className}`, type: "button", "aria-label": t(name), title: t(name), onclick: (event) => {
      dropFocus(event);
      action();
    } }, icon(name));

  const askToStop = async () => {
    const moment = engine.bookmark(); // the time while answering does not count
    if (await confirmDialog(t("confirmStop"), t("stop"))) engine.stop(moment);
  };
  const actions = {
    " ": () => (engine.run.status === "running" && !engine.isSimple ? askToStop() : engine.toggle()),
    ArrowLeft: () => engine.prev(),
    ArrowRight: () => engine.next(),
  };
  const prev = button("prev", actions.ArrowLeft);
  const main = button("play", actions[" "], "control-main");
  const next = button("next", actions.ArrowRight);
  slot("controls").append(h("div", { class: "controls" }, prev, main, next));

  bus.on("change", ({ status, plan }) => {
    const empty = !plan.segments.length;
    const name = status !== "running" ? "play" : engine.isSimple ? "pause" : "stop";
    main.replaceChildren(icon(name));
    main.classList.toggle("is-stop", name === "stop");
    main.setAttribute("aria-label", t(name));
    main.title = t(name);
    main.disabled = prev.disabled = empty;
    next.disabled = empty || status === "done";
  });

  // Space = main button, arrows = previous/next
  document.addEventListener("keydown", (event) => {
    if (event.repeat || document.querySelector("dialog[open]")) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest("button, input, select, textarea")) return;
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  });
}
