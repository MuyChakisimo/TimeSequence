import { h, icon, slot } from "../core/dom.js";
import { openDialog } from "../core/dialog.js";
import { t } from "../core/i18n.js";
import { formatClock, formatDuration } from "../core/time.js";

const STEPS = [30, 60, 300]; // seconds

// The +/- button: changes the time of the box selected in the sequence bar,
// or of the current one. Only the sequence on screen changes, not the saved one.
export function setupAdjustTime({ bus, engine }) {
  let selectedId = null;

  // What would change right now. For the current part, its time is what is left.
  const getTarget = () => {
    const { segment: current, leftMs, plan, totalLeftMs } = engine.snapshot();
    const segment = plan.segments.find((s) => s.id === selectedId) ?? current;
    if (!segment || !engine.canAdjust(0, segment.id)) return null;
    const isCurrent = segment.id === current?.id;
    return { segment, isCurrent, seconds: isCurrent ? Math.ceil(leftMs / 1000) : segment.seconds, totalLeftMs };
  };

  const open = () => {
    const title = h("p", { class: "adjust-title" });
    const time = h("p", { class: "adjust-time" });
    const kind = h("p", { class: "hint" });
    const ends = h("p", { class: "hint" });
    const change = (seconds) => engine.adjust(seconds, getTarget()?.segment.id);

    const step = (seconds) => h("button", {
      class: "button", type: "button", "data-step": seconds, onclick: () => change(seconds),
    }, `${seconds < 0 ? "−" : "+"}${formatDuration(Math.abs(seconds))}`);
    const steps = [...STEPS.map((s) => step(-s)), ...STEPS.map((s) => step(s))];

    const field = (label, max) =>
      h("input", { type: "number", inputmode: "numeric", min: 0, max, placeholder: "0", "aria-label": label, oninput: () => render() });
    const minutes = field(t("minutes"), 600);
    const seconds = field(t("seconds"), 59);
    const typed = () => Math.round(Number(minutes.value) * 60 + Number(seconds.value));
    const apply = h("button", { class: "button button-primary", type: "submit" }, t("apply"));
    const exact = h("form", {
      class: "adjust-exact",
      onsubmit: (event) => {
        event.preventDefault();
        const target = getTarget();
        const wanted = typed();
        if (!target || !(wanted > 0)) return;
        minutes.value = seconds.value = "";
        change(wanted - target.seconds);
        render();
      },
    }, h("span", {}, t("setTo")), minutes, ":", seconds, apply);

    const render = () => {
      const target = getTarget();
      title.textContent = !target ? t("nothingToAdjust")
        : target.segment.kind === "gap" ? t("transition") : target.segment.title || t("untitled");
      time.textContent = target ? formatDuration(target.seconds) : "";
      kind.textContent = target ? t(target.isCurrent && engine.isActive ? "timeLeft" : "length") : "";
      ends.textContent = target ? `${t("ends")} ${formatClock(Date.now() + target.totalLeftMs)}` : "";
      for (const button of steps) button.disabled = !target || !engine.canAdjust(Number(button.dataset.step), target.segment.id);
      apply.disabled = !target || !(typed() > 0);
    };

    const stop = [bus.on("change", render), bus.on("tick", render)];
    openDialog({
      title: t("adjustTime"),
      className: "dialog-small",
      onClose: () => stop.forEach((off) => off()),
      body: h("div", { class: "adjust" }, title, h("div", {}, time, kind), h("div", { class: "adjust-steps" }, steps), exact, ends),
    });
    render();
  };

  const button = h("button", {
    class: "icon-button", type: "button", "aria-label": t("adjustTime"), title: t("adjustTime"), onclick: open,
  }, icon("plusminus"));
  slot("adjust").append(button);

  bus.on("segment:select", (id) => (selectedId = id));
  bus.on("change", () => (button.disabled = !getTarget()));
}
