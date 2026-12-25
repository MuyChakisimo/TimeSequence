import { h, setText, slot, withColons } from "../core/dom.js";
import { t } from "../core/i18n.js";
import { formatDuration } from "../core/time.js";

export function setupTimerDisplay({ bus }) {
  const title = h("h1", { class: "timer-title" });
  const digits = h("div", { class: "timer-digits", role: "timer" });
  const next = h("p", { class: "timer-next" });
  const choose = h("button", { class: "button button-primary", type: "button", onclick: () => bus.emit("menu:open") }, t("chooseSequence"));
  slot("timer").append(title, h("div", { class: "timer-stage" }, digits), next, choose);

  const heading = ({ status, phase, segment }) => {
    if (!segment) return t("noSequence");
    if (status === "done") return t("finished");
    if (phase === "extra") return t("extraTime");
    if (phase === "over") return t("overTime");
    return segment.kind === "gap" ? t("transition") : segment.title || t("untitled");
  };

  const render = (state) => {
    const { leftMs, phase, segment, status, overtime } = state;
    const over = overtime || (phase === "over" && status !== "done");
    const text = over
      ? `+${formatDuration(Math.floor(-leftMs / 1000))}`
      : formatDuration(Math.ceil(Math.max(0, leftMs) / 1000));

    setText(title, heading(state));
    if (digits.textContent !== text) digits.replaceChildren(...withColons(text));
    const size = text.length > 6 ? "long" : text.length > 5 ? "medium" : text.length > 4 ? "short" : "tiny";
    if (digits.dataset.size !== size) digits.dataset.size = size;
    setText(next, !segment || status === "done" || phase !== "part" ? "" : state.next ? t("nextUp", { title: state.next.title }) : t("lastPart"));
    choose.hidden = Boolean(segment);
  };

  bus.on("change", render);
  bus.on("tick", render);
}
