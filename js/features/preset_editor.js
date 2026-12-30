import { h, icon, iconButton, switchButton } from "../core/dom.js";
import { confirmDialog } from "../core/dialog.js";
import { enableDragSort } from "../core/drag_sort.js";
import { t } from "../core/i18n.js";
import { formatClock, formatDuration, formatTotal, timeOnDay } from "../core/time.js";
import { timeField } from "../core/time_field.js";
import { autoFill, buildPlan } from "../engine/planner.js";
import { neighbor, reorder, swap } from "../engine/reorder.js";
import { COLORS, createPart, createSequence } from "../engine/sequence.js";

// The panel beside the menu for creating or changing a saved sequence.
// Opened with bus.emit("preset:edit", preset), or null for a new one.
export function setupPresetEditor({ bus, engine, presets, panel }) {
  const edit = (preset) => openEditor(panel, preset, {
    onSave(sequence) {
      const saved = presets.save({ ...sequence, id: preset?.id });
      // Same sequence on screen: update it too, without disturbing the timer.
      if (engine.sequence.sourceId === saved.id) engine.edit({ ...saved, sourceId: saved.id });
    },
    onDelete() {
      presets.remove(preset.id);
      if (engine.sequence.sourceId === preset.id) engine.edit({ sourceId: "" });
    },
  });

  bus.on("preset:edit", async (preset) => {
    if (await panel.dismiss()) edit(preset); // another one may be open
  });
}

function openEditor(panel, preset, { onSave, onDelete }) {
  const draft = createSequence(preset ?? {});
  const original = JSON.stringify(draft);
  const rows = new Map(); // part id -> the fields refresh() keeps up to date

  /* ---------- sections and transitions ---------- */

  const list = h("ol", { class: "part-list" });
  const summary = h("div", { class: "editor-summary", role: "status" });
  const fillButton = h("button", { class: "button fill-button", type: "button", onclick: () => {
    draft.parts = autoFill(draft.parts);
    draw();
  } });
  const error = h("p", { class: "form-error", role: "alert" });

  const timeControls = (part) => {
    // Typing the time of a transition locks it; the other transitions make room.
    const time = timeField({ hours: !part.transition, onInput: (seconds) => {
      part.auto = false;
      part.seconds = seconds;
      refresh();
    } });
    // Auto or manual, never both: turning one on turns the other off
    const switches = {};
    const toggle = (key, name, change) => (switches[key] = switchButton({ label: icon(key === "live" ? "auto" : key), name, on: part[key], onchange: (on) => {
      Object.assign(part, change(on));
      for (const each in switches) switches[each].setAttribute("aria-checked", String(part[each]));
      if (part.transition) refresh();
    } }));
    const toggles = part.transition
      ? [toggle("manual", t("manualTransitionHint"), (on) => ({ manual: on }))]
      : [
          toggle("live", t("autoHint"), (on) => (on ? { live: true, manual: false } : { live: false })),
          toggle("manual", t("manualHint"), (on) => (on ? { manual: true, live: false } : { manual: false })),
        ];
    const lock = part.transition && switchButton({ label: icon("lock"), name: t("lockHint"), on: !part.auto, onchange: (on) => {
      part.seconds = on ? time.get() : 60; // unlocked, it shares evenly with the others
      part.auto = !on;
      refresh();
    } });
    // A manual transition only counts up: it has no time to show or lock
    const noTime = part.transition && h("span", { class: "no-time" }, "-:--");
    const el = h("span", { class: "part-time" }, time.el, noTime, lock, toggles);
    rows.set(part.id, { part, time, noTime, lock, el });
    return el;
  };

  const nameOf = (part) => part.title || t(part.transition ? "transition" : "untitled");

  const grip = (part) => h("button", {
    class: "grip", type: "button", title: t("dragHint"),
    "aria-label": `${t("move")}: ${nameOf(part)}`,
  }, icon("grip"));

  const removeButton = (part) => iconButton("close", t("delete"), () => {
    const at = draft.parts.indexOf(part);
    draft.parts.splice(at, 1);
    // Don't leave two transitions together, or one at either end, unless it has a title
    const isPlain = (other) => other?.transition && !other.title;
    const [before, after] = [draft.parts[at - 1], draft.parts[at]];
    if (!part.transition && isPlain(before) && (!after || after.transition)) draft.parts.splice(at - 1, 1);
    else if (!part.transition && isPlain(after) && (!before || before.transition)) draft.parts.splice(at, 1);
    draw();
  }, { className: "icon-small remove", "aria-label": `${t("delete")}: ${nameOf(part)}` });

  const transitionRow = (part) => {
    const label = h("input", { class: "transition-title", type: "text", maxlength: 80, value: part.title, "aria-label": t("transitionTitle"),
      oninput: (event) => (part.title = event.target.value) });
    const row = h("li", { class: "transition-row", "data-part": part.id }, grip(part), label, timeControls(part), removeButton(part));
    rows.get(part.id).label = label;
    return row;
  };

  const sectionRow = (part) => {
    const palette = h("div", { class: "palette", hidden: true }, COLORS.map((color) =>
      h("button", {
        class: `swatch color-${color}`, type: "button", "aria-label": t(`color_${color}`), title: t(`color_${color}`),
        onclick: () => {
          row.classList.replace(`color-${part.color}`, `color-${color}`);
          part.color = color;
          palette.hidden = true;
          swatch.focus();
        },
      })));
    const swatch = h("button", {
      class: "icon-button icon-small", type: "button", "aria-label": t("color"), title: t("color"),
      onclick: () => (palette.hidden = !palette.hidden),
    }, h("span", { class: "color-dot" }));
    const row = h("li", { class: `section-row color-${part.color}`, "data-part": part.id },
      grip(part),
      h("input", {
        class: "part-title", type: "text", maxlength: 80, value: part.title, placeholder: t("sectionTitle"), "aria-label": t("sectionTitle"),
        oninput: (event) => (part.title = event.target.value),
      }),
      timeControls(part), swatch, removeButton(part), palette);
    return row;
  };

  // A thin line where a transition could go: between two sections, or at either end
  const insertRow = (index) => h("li", { class: "insert-row" },
    h("button", { type: "button", onclick: () => {
      draft.parts.splice(index, 0, createPart({ transition: true, seconds: 60, auto: true }));
      draw();
    } }, `+ ${t("transition")}`));

  // Rows are kept while their part is the same, so moving one is quick
  const kept = new Map(); // id -> { part, row }
  const rowOf = (part) => {
    if (kept.get(part.id)?.part !== part) kept.set(part.id, { part, row: part.transition ? transitionRow(part) : sectionRow(part) });
    return kept.get(part.id).row;
  };

  function draw() {
    for (const id of kept.keys()) if (!draft.parts.some((part) => part.id === id)) [kept, rows].forEach((map) => map.delete(id));
    const canInsert = (i) => draft.parts.length > 0 && !draft.parts[i - 1]?.transition && !draft.parts[i]?.transition;
    list.replaceChildren(
      ...(canInsert(0) ? [insertRow(0)] : []),
      ...draft.parts.flatMap((part, i) => (canInsert(i + 1) ? [rowOf(part), insertRow(i + 1)] : [rowOf(part)])));
    refresh();
  }

  function refresh() {
    const plan = buildPlan(draft);
    error.textContent = "";
    for (const { part, time, noTime, lock, el, label } of rows.values()) {
      if (!time.isFocused) time.show(plan.times.get(part.id));
      if (part.transition) {
        lock.setAttribute("aria-checked", String(!part.auto));
        time.el.hidden = lock.hidden = part.manual;
        noTime.hidden = !part.manual;
      }
      el.classList.toggle("is-auto", part.auto);
      if (label) label.placeholder = part.auto || part.manual ? t("transition") : t("addedTime");
    }
    summary.classList.toggle("is-over", plan.overBy > 0);
    summary.replaceChildren(
      plan.limitSec ? t("totalOf", { total: formatTotal(plan.total), limit: formatTotal(plan.limitSec) }) : formatTotal(plan.total),
      ...(plan.overBy ? [icon("warning"), h("span", { class: "visually-hidden" }, t("overLimit"))] : []));
    const sections = draft.parts.filter((part) => !part.transition).length;
    fillButton.disabled = !plan.unused || sections < 2;
    fillButton.textContent = `${t("autoFill")}${plan.unused ? ` ${formatDuration(plan.unused)}` : ""}`;
    const starts = timeOnDay(draft.startTime, Date.now());
    ends.textContent = starts ? formatClock(starts + (plan.limitSec || plan.total) * 1000) : "–";
  }

  const sorter = enableDragSort(list, {
    axis: "y",
    handle: ".grip",
    // On small screens the whole window scrolls instead of the list
    findScroller: () => (list.scrollHeight > list.clientHeight + 1 ? list : list.parentElement),
    arrange: (id, beforeId) => reorder(draft.parts, id, beforeId).map((part) => part.id),
    onDrop(id, beforeId) {
      draft.parts = reorder(draft.parts, id, beforeId);
      draw();
    },
    onNudge(id, direction) {
      const other = neighbor(draft.parts, id, direction);
      if (!other) return;
      draft.parts = swap(draft.parts, id, other.id);
      draw();
    },
  });

  const addSection = () => {
    const color = draft.parts.findLast?.((part) => !part.transition)?.color;
    draft.parts.push(createPart({ color }));
    draw();
    const row = rowOf(draft.parts.at(-1));
    row.querySelector(".part-title").focus();
    row.scrollIntoView({ block: "nearest" });
  };

  /* ---------- name, max time, options ---------- */

  const name = h("input", { type: "text", maxlength: 60, value: draft.name, placeholder: t("sequenceName"), autocomplete: "off",
    oninput: (event) => (draft.name = event.target.value) });
  const limit = timeField({ label: t("maxTime"), onInput: (seconds) => {
    draft.limitSec = seconds;
    refresh();
  } });
  limit.show(draft.limitSec);
  const start = h("input", { type: "time", value: draft.startTime, oninput: () => {
    draft.startTime = start.value;
    refresh();
  } });
  const ends = h("output", { class: "editor-ends" });

  const keepGoing = switchButton({ label: icon("keepgoing"), name: t("continueAtEnd"), on: draft.continueAtEnd, onchange: (on) => {
    draft.continueAtEnd = on;
    keepGoing.setAttribute("aria-checked", String(on));
  } });

  const deleteButton = preset?.id && iconButton("trash", t("deleteSequence"), async () => {
    if (!(await confirmDialog(t("confirmDelete", { name: preset.name || t("untitled") }), t("delete")))) return;
    onDelete();
    view.close();
  }, { className: "delete-button" });

  /* ---------- panel ---------- */

  const save = () => {
    const missing = draft.parts.find((part) => !part.transition && !(part.seconds > 0));
    if (!draft.parts.some((part) => !part.transition)) return void (error.textContent = t("needSections"));
    if (missing) {
      error.textContent = t("needTime");
      rows.get(missing.id).time.focus();
      return;
    }
    onSave(createSequence({ ...draft, parts: draft.parts.filter((part) => !part.transition || part.auto || part.manual || part.seconds > 0) }));
    view.close();
  };

  const view = panel.open({
    title: preset?.id ? t("editSequence") : t("newSequence"),
    className: "editor",
    onClose: () => sorter.destroy(),
    guard: async () =>
      JSON.stringify(createSequence(draft)) === original || confirmDialog(t("confirmDiscard"), t("discard")),
    body: [
      h("div", { class: "editor-top" },
        h("label", { class: "field editor-name" }, t("sequenceName"), name),
        h("div", { class: "field" }, t("maxTime"), limit.el),
        h("label", { class: "field" }, t("startTime"), start),
        h("div", { class: "field editor-ends-field" }, t("ends"), ends),
        keepGoing,
        deleteButton),
      h("div", { class: "editor-heading" },
        h("h3", {}, t("sections")),
        summary,
        fillButton,
        iconButton("plus", t("addSection"), addSection)),
      list,
    ],
    footer: [error, h("button", { class: "button button-primary", type: "button", onclick: save }, t("save"))],
  });
  draw();
  if (!preset) name.focus();
}
