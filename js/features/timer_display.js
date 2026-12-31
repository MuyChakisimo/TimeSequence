import { h, setText, slot } from "../core/dom.js";
import { t } from "../core/i18n.js";
import { formatDuration } from "../core/time.js";

const MAX_STRETCH = 1.7; // taller than this, the digits get hard to read

// "+1:05" -> the "+", the digits and the ":" apart, since each has its own place
const split = (text) => text.split(/([:+])/).filter(Boolean);
const pieceOf = (text) => (text === ":" ? h("span", { class: "colon" }, text) : text === "+" ? h("span", { class: "plus" }, text) : document.createTextNode(text));

export function setupTimerDisplay({ bus }) {
  const title = h("h1", {});
  const digits = h("div", { class: "timer-digits", role: "timer" });
  const stage = h("div", { class: "timer-stage" }, digits);
  const choose = h("button", { class: "button button-primary", type: "button", onclick: () => bus.emit("menu:open") }, t("chooseSequence"));
  slot("timer").append(title, stage, choose);

  // The sequence bar already names what is playing; this is for screen readers
  const heading = ({ status, phase, segment }) => {
    if (!segment) return t("noSequence");
    if (status === "done") return t("finished");
    if (phase === "extra") return t("extraTime");
    if (phase === "over") return t("overTime");
    return segment.title || t(segment.kind === "gap" ? "transition" : "untitled");
  };

  // The styles make the digits as wide as fits. If there is height left, they are stretched into it.
  const stretch = () => {
    const height = parseFloat(getComputedStyle(digits).fontSize) * parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--digit-height") || 0.75);
    const by = Math.min(MAX_STRETCH, Math.max(1, (stage.clientHeight * 0.96) / height));
    digits.style.setProperty("--stretch", Number.isFinite(by) ? by.toFixed(3) : 1);
  };
  new ResizeObserver(stretch).observe(stage);

  // Shows the time. Usually only some digits change; when the text gets longer or
  // shorter, the styles are told how wide it is.
  let shape = "";
  const show = (text) => {
    const now = text.replace(/\d/g, "0");
    if (now === shape) {
      split(text).forEach((piece, i) => {
        const node = digits.childNodes[i];
        if (node.textContent !== piece) node.textContent = piece;
      });
      return;
    }
    shape = now;
    digits.replaceChildren(...split(text).map(pieceOf));
    digits.style.setProperty("--digit-count", now.split("0").length - 1);
    digits.style.setProperty("--colon-count", now.split(":").length - 1);
    digits.style.setProperty("--plus-count", now.split("+").length - 1);
    stretch();
  };

  const render = (state) => {
    const { leftMs, elapsedMs, phase, segment, status, overtime, countsUp } = state;
    const over = overtime || (phase === "over" && status !== "done");
    const text = countsUp ? formatDuration(Math.floor(elapsedMs / 1000))
      : over
      ? `+${formatDuration(Math.floor(-leftMs / 1000))}`
      : formatDuration(Math.ceil(Math.max(0, leftMs) / 1000));

    setText(title, heading(state));
    title.className = segment ? "visually-hidden" : "timer-title";
    show(text);
    choose.hidden = Boolean(segment);
  };

  bus.on("change", render);
  bus.on("tick", render);
}
