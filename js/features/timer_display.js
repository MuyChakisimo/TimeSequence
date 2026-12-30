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

  // Shows the time. Usually only some digits change; when the text gets longer or
  // shorter, the styles are told how wide it is and make it as big as fits.
  let shape = "";
  const show = (text) => {
    const now = text.replace(/\d/g, "0");
    if (now === shape) {
      text.split(/(:)/).forEach((piece, i) => {
        const node = digits.childNodes[i];
        if (node.textContent !== piece) node.textContent = piece;
      });
      return;
    }
    shape = now;
    digits.replaceChildren(...withColons(text));
    digits.style.setProperty("--digit-count", now.split("0").length - 1);
    digits.style.setProperty("--colon-count", now.split(":").length - 1);
    digits.style.setProperty("--plus-count", now.split("+").length - 1);
  };

  const render = (state) => {
    const { leftMs, elapsedMs, phase, segment, status, overtime, countsUp } = state;
    const over = overtime || (phase === "over" && status !== "done");
    const text = countsUp ? formatDuration(Math.floor(elapsedMs / 1000))
      : over
      ? `+${formatDuration(Math.floor(-leftMs / 1000))}`
      : formatDuration(Math.ceil(Math.max(0, leftMs) / 1000));

    setText(title, heading(state));
    show(text);
    setText(next, !segment || status === "done" || phase !== "part" ? "" : state.next ? t("nextUp", { title: state.next.title }) : t("lastPart"));
    choose.hidden = Boolean(segment);
  };

  bus.on("change", render);
  bus.on("tick", render);
}
