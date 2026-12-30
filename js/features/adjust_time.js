import { h, iconButton, slot, withColons } from "../core/dom.js";
import { openDialog } from "../core/dialog.js";
import { t } from "../core/i18n.js";
import { formatClock, formatDuration } from "../core/time.js";
import { timeField } from "../core/time_field.js";

const STEPS = [30, 60, 300]; // seconds

// The +/- button: changes the time and title of the box selected in the sequence bar,
// or of the current one. Only the sequence on screen changes, not the saved one.
// With nothing on screen, it sets up a simple timer: a sequence of one part.
export function setupAdjustTime({ bus, engine }) {
  let selectedId = null;

  // What would change right now. For the current part, its time is what is left;
  // if it counts up, what is set aside for it.
  const getTarget = () => {
    const { segment: current, leftMs, plan, totalLeftMs, countsUp } = engine.snapshot();
    const segment = plan.segments.find((s) => s.id === selectedId) ?? current;
    if (!segment || !engine.canAdjust(0, segment.id)) return null;
    const isCurrent = segment.id === current?.id && !countsUp;
    return { segment, isCurrent, seconds: isCurrent ? Math.ceil(leftMs / 1000) : segment.seconds, totalLeftMs };
  };

  // Nothing loaded, or a simple timer that has finished
  const canStartTimer = () => {
    const { plan, sequence, status } = engine.snapshot();
    return !plan.segments.length || (status === "done" && !sequence.sourceId && plan.segments.length === 1);
  };

  const open = () => {
    const heading = h("p", { class: "adjust-title" });
    // While typing, it keeps naming the same part even if the timer moves on
    let titleId = null;
    const title = h("input", {
      type: "text", maxlength: 80, class: "adjust-title", placeholder: t("sectionTitle"), "aria-label": t("sectionTitle"),
      oninput: () => engine.updatePart(titleId, { title: title.value }),
      onblur: () => render(),
    });
    const time = h("p", { class: "adjust-time" });
    const kind = h("p", { class: "hint" });
    const ends = h("p", { class: "hint" });
    const change = (seconds) => {
      if (!canStartTimer()) engine.adjust(seconds, getTarget()?.segment.id);
      else if (seconds > 0) engine.load({ name: t("simpleTimer"), parts: [{ title: t("simpleTimer"), seconds }] });
    };

    const step = (seconds) => h("button", {
      class: "button", type: "button", "data-step": seconds, onclick: () => change(seconds),
    }, `${seconds < 0 ? "−" : "+"}${formatDuration(Math.abs(seconds))}`);
    const steps = [...STEPS.map((s) => step(-s)), ...STEPS.map((s) => step(s))];

    const typed = timeField({ label: t("setTo"), onInput: () => render() });
    const apply = h("button", { class: "button button-primary", type: "submit" }, t("apply"));
    const exact = h("form", {
      class: "adjust-exact",
      onsubmit: (event) => {
        event.preventDefault();
        const target = getTarget();
        const wanted = typed.get();
        if (!(target || canStartTimer()) || !wanted) return;
        typed.show(0);
        change(wanted - (target?.seconds ?? 0));
        render();
      },
    }, h("span", {}, t("setTo")), typed.el, apply);

    const render = () => {
      const target = getTarget();
      const isNew = !target && canStartTimer();
      const isSection = target?.segment.kind === "part";
      title.hidden = !isSection;
      heading.hidden = isSection;
      heading.textContent = t(target ? "transition" : isNew ? "simpleTimer" : "nothingToAdjust");
      if (isSection && document.activeElement !== title) {
        titleId = target.segment.id;
        title.value = target.segment.title;
      }
      time.replaceChildren(...withColons(target || isNew ? `${target?.seconds < 0 ? "+" : ""}${formatDuration(Math.abs(target?.seconds ?? 0))}` : ""));
      kind.textContent = target ? t(target.seconds < 0 ? "overTime" : target.isCurrent && engine.isActive ? "timeLeft" : "length") : "";
      ends.textContent = target ? `${t("ends")} ${formatClock(Date.now() + target.totalLeftMs)}` : "";
      for (const button of steps) {
        const seconds = Number(button.dataset.step);
        button.disabled = isNew ? seconds < 0 : !target || !engine.canAdjust(seconds, target.segment.id);
      }
      apply.disabled = !(target || isNew) || !typed.get();
    };

    const stop = [bus.on("change", render), bus.on("tick", render)];
    openDialog({
      title: t("adjustTime"),
      className: "dialog-small",
      onClose: () => stop.forEach((off) => off()),
      body: h("div", { class: "adjust" }, title, heading, h("div", {}, time, kind), h("div", { class: "adjust-steps" }, steps), exact, ends),
    });
    render();
  };

  const button = iconButton("plusminus", t("adjustTime"), open);
  slot("adjust").append(button);

  const update = () => (button.disabled = !getTarget() && !canStartTimer());
  bus.on("segment:select", (id) => {
    selectedId = id;
    update();
  });
  bus.on("change", update);
}
