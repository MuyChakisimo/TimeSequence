import { h, icon } from "../core/dom.js";
import { openDialog } from "../core/dialog.js";
import { t } from "../core/i18n.js";
import { formatDuration } from "../core/time.js";
import { buildPlan } from "../engine/planner.js";
import { createPart, createSequence } from "../engine/sequence.js";
import { numberInput, sectionSelect } from "./part_form.js";

// The full editor: name, limit, transitions, start time and every part.
// Used for templates, the sequence on screen and imported programs.
export function openSequenceForm({ title, sequence, actions }) {
  const draft = createSequence(sequence);
  const summary = h("p", { class: "form-summary", role: "status" });
  const list = h("ol", { class: "part-list" });
  const error = h("p", { class: "form-error", role: "alert" });

  const refresh = () => {
    const plan = buildPlan(draft);
    error.textContent = "";
    summary.classList.toggle("is-over", plan.overBy > 0);
    summary.textContent = [
      plan.overBy ? `⚠️ ${t("overLimit", { time: formatDuration(plan.overBy) })}` : "",
      `${t("total")} ${formatDuration(plan.total)}${plan.limitSec ? ` ${t("ofLimit", { limit: formatDuration(plan.limitSec) })}` : ""}`,
      plan.autoSeconds !== null ? t("autoShare", { time: formatDuration(plan.autoSeconds) })
        : plan.unused ? t("underLimit", { time: formatDuration(plan.unused) }) : "",
    ].filter(Boolean).join(" · ");
  };

  const move = (index, by) => {
    const [part] = draft.parts.splice(index, 1);
    draft.parts.splice(index + by, 0, part);
    renderParts();
    list.children[index + by].querySelector(by < 0 ? ".move-up" : ".move-down").focus();
  };

  const row = (part, index) => {
    const setTime = () => {
      part.seconds = Number(minutes.value) * 60 + Number(seconds.value);
      refresh();
    };
    const minutes = numberInput(Math.floor(part.seconds / 60), t("minutes"), 600, setTime);
    const seconds = numberInput(part.seconds % 60, t("seconds"), 59, setTime);
    const time = h("span", { class: "part-time" }, minutes, ":", seconds);
    time.hidden = part.auto;
    const small = (name, label, disabled, onclick, extra = "") =>
      h("button", { class: `icon-button icon-small ${extra}`, type: "button", "aria-label": label, title: label, disabled, onclick }, icon(name));

    const buttons = h("span", { class: "part-buttons" },
      small("up", t("moveUp"), index === 0, () => move(index, -1), "move-up"),
      small("down", t("moveDown"), index === draft.parts.length - 1, () => move(index, 1), "move-down"),
      small("close", t("delete"), false, () => { draft.parts.splice(index, 1); renderParts(); }));

    if (part.transition) {
      return h("li", { class: "part-row part-transition" },
        h("span", {}, t("transition")),
        h("div", { class: "part-tools" }, time, buttons));
    }

    return h("li", { class: `part-row section-${part.section}` },
      h("input", { class: "part-title", type: "text", maxlength: 80, value: part.title, placeholder: t("title"), "aria-label": t("title"),
        oninput: (e) => (part.title = e.target.value) }),
      h("div", { class: "part-tools" },
        time,
        h("label", { class: "check", title: t("autoFill") },
          h("input", { type: "checkbox", checked: part.auto,
            onchange: (e) => { part.auto = e.target.checked; time.hidden = part.auto; refresh(); } }),
          t("auto")),
        sectionSelect(part.section, (e) => {
          part.section = e.target.value;
          e.target.closest("li").className = `part-row section-${part.section}`;
          refresh();
        }),
        buttons));
  };

  const renderParts = () => {
    list.replaceChildren(...draft.parts.map(row));
    refresh();
  };

  const add = (part) => {
    draft.parts.push(createPart(part));
    renderParts();
    list.lastElementChild.querySelector("input").focus();
  };

  const minutesField = (label, key) =>
    h("label", { class: "field" }, t(label),
      h("input", { type: "number", inputmode: "decimal", min: 0, step: "any", value: draft[key] / 60,
        oninput: (e) => { draft[key] = Math.max(0, Math.round(Number(e.target.value) * 60)); refresh(); } }));

  const body = h("div", { class: "form" },
    h("label", { class: "field" }, t("name"),
      h("input", { type: "text", maxlength: 60, value: draft.name, oninput: (e) => (draft.name = e.target.value) })),
    h("div", { class: "field-row" },
      minutesField("limit", "limitSec"),
      minutesField("gap", "gapSec"),
      h("label", { class: "field" }, t("startTime"),
        h("input", { type: "time", value: draft.startTime, oninput: (e) => (draft.startTime = e.target.value) }))),
    h("p", { class: "hint" }, t("noLimitHint")),
    h("h3", {}, t("parts")),
    list,
    h("div", { class: "field-row" },
      h("button", { class: "button", type: "button", onclick: () => add() }, t("addPart")),
      h("button", { class: "button", type: "button", onclick: () => add({ transition: true, seconds: 60 }) }, t("addTransition"))),
  );

  // Each action gets the finished sequence, only when it is valid.
  const run = (onSelect) => () => {
    if (!draft.parts.length) return void (error.textContent = t("needParts"));
    const missing = draft.parts.findIndex((part) => !part.auto && !(part.seconds > 0));
    if (missing >= 0) {
      error.textContent = t("needTime");
      list.children[missing].querySelector(".part-time input").focus();
      return;
    }
    onSelect(createSequence(draft));
    dialog.close();
  };

  const dialog = openDialog({
    title,
    className: "dialog-large",
    body,
    footer: [
      h("div", { class: "footer-status" }, summary, error),
      actions.map(({ label, primary, onSelect }) =>
        h("button", { class: `button ${primary ? "button-primary" : ""}`, type: "button", onclick: run(onSelect) }, label)),
    ],
  });
  renderParts();
}
