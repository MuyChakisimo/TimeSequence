import { h, icon } from "../core/dom.js";
import { confirmDialog, openDialog } from "../core/dialog.js";
import { enableDragSort } from "../core/drag_sort.js";
import { t } from "../core/i18n.js";
import { formatDuration, formatTotal } from "../core/time.js";
import { autoFill, buildPlan } from "../engine/planner.js";
import { neighbor, reorder, swap } from "../engine/reorder.js";
import { COLORS, createPart, createSequence } from "../engine/sequence.js";

const NEW_PRESET = { limitSec: 60 * 60 };

// The middle panel for creating or changing a saved sequence.
// Opened with bus.emit("preset:edit", preset), or null for a new one.
export function setupPresetEditor({ bus, engine, presets }) {
  bus.on("preset:edit", (preset) => openEditor(preset, {
    onSave(sequence) {
      const saved = presets.save({ ...sequence, id: preset?.id });
      // Same sequence on screen: update it too, without disturbing the timer.
      if (engine.sequence.sourceId === saved.id) engine.edit({ ...saved, sourceId: saved.id });
    },
    onDelete() {
      presets.remove(preset.id);
      if (engine.sequence.sourceId === preset.id) engine.edit({ sourceId: "" });
    },
  }));
}

function openEditor(preset, { onSave, onDelete }) {
  const draft = createSequence(preset ?? NEW_PRESET);
  const original = JSON.stringify(draft);
  const rows = new Map(); // part id -> the fields refresh() keeps up to date

  /* ---------- sections and transitions ---------- */

  const list = h("ol", { class: "part-list" });
  const summary = h("div", { class: "editor-summary", role: "status" });
  const fillButton = h("button", { class: "button", type: "button", onclick: () => {
    draft.parts = autoFill(draft.parts);
    draw();
  } });
  const error = h("p", { class: "form-error", role: "alert" });

  const timeFields = (part) => {
    const field = (label, max) => h("input", {
      type: "number", inputmode: "numeric", min: 0, max, placeholder: "0", "aria-label": label,
      // Typing a time makes it fixed; everything automatic is worked out again.
      oninput: () => {
        part.auto = false;
        part.seconds = Number(minutes.value) * 60 + Number(seconds.value);
        refresh();
      },
      onfocus: (event) => event.target.select(),
    });
    const minutes = field(t("minutes"), 600);
    const seconds = field(t("seconds"), 59);
    const auto = h("button", { class: "auto-toggle", type: "button", title: t("autoHint"), onclick: () => {
      part.seconds = Number(minutes.value) * 60 + Number(seconds.value);
      part.auto = !part.auto;
      refresh();
    } }, t("auto"));
    rows.set(part.id, { part, minutes, seconds, auto });
    return h("span", { class: "part-time" }, minutes, ":", seconds, auto);
  };

  const grip = (part) => h("button", {
    class: "grip", type: "button", title: t("dragHint"),
    "aria-label": `${t("move")}: ${part.transition ? t("transition") : part.title || t("untitled")}`,
  }, icon("grip"));

  const removeButton = (part) => h("button", {
    class: "icon-button icon-small remove", type: "button", title: t("delete"),
    "aria-label": `${t("delete")}: ${part.transition ? t("transition") : part.title || t("untitled")}`,
    onclick: () => {
      const at = draft.parts.indexOf(part);
      draft.parts.splice(at, 1);
      // Don't leave two transitions together, or one at either end
      const [before, after] = [draft.parts[at - 1], draft.parts[at]];
      if (!part.transition && before?.transition && (!after || after.transition)) draft.parts.splice(at - 1, 1);
      else if (!part.transition && after?.transition && !before) draft.parts.splice(at, 1);
      draw();
    },
  }, icon("close"));

  const transitionRow = (part) => {
    const label = h("span", { class: "transition-label" });
    const row = h("li", { class: "transition-row", "data-part": part.id }, grip(part), label, timeFields(part), removeButton(part));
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
      timeFields(part), swatch, removeButton(part), palette);
    return row;
  };

  // A thin line between two sections that have no transition yet
  const insertRow = (index) => h("li", { class: "insert-row" },
    h("button", { type: "button", onclick: () => {
      draft.parts.splice(index, 0, createPart({ transition: true, seconds: 60 }));
      draw();
    } }, `+ ${t("transition")}`));

  function draw() {
    rows.clear();
    list.replaceChildren(...draft.parts.flatMap((part, i) => {
      const next = draft.parts[i + 1];
      const row = part.transition ? transitionRow(part) : sectionRow(part);
      return next && !part.transition && !next.transition ? [row, insertRow(i + 1)] : [row];
    }));
    refresh();
  }

  function refresh() {
    const plan = buildPlan(draft);
    error.textContent = "";
    for (const { part, minutes, seconds, auto, label } of rows.values()) {
      const time = plan.times.get(part.id);
      const typing = [minutes, seconds].includes(document.activeElement) && !part.auto;
      if (!typing) {
        minutes.value = Math.floor(time / 60) || "";
        seconds.value = time % 60 || "";
      }
      auto.setAttribute("aria-pressed", String(part.auto));
      if (label) label.textContent = part.auto ? t("transition") : t("addedTime");
    }
    summary.classList.toggle("is-over", plan.overBy > 0);
    summary.replaceChildren(
      plan.limitSec ? t("totalOf", { total: formatTotal(plan.total), limit: formatTotal(plan.limitSec) }) : formatTotal(plan.total),
      ...(plan.overBy ? [icon("warning"), h("span", { class: "visually-hidden" }, t("overLimit"))] : []));
    const sections = draft.parts.filter((part) => !part.transition).length;
    fillButton.hidden = !plan.unused || sections < 2;
    fillButton.textContent = t("autoFill", { time: formatDuration(plan.unused) });
  }

  const sorter = enableDragSort(list, {
    axis: "y",
    handle: ".grip",
    // On small screens the whole window scrolls instead of the list
    findScroller: () => (list.scrollHeight > list.clientHeight + 1 ? list : list.parentElement),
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
    list.lastElementChild.querySelector(".part-title").focus();
    list.lastElementChild.scrollIntoView({ block: "nearest" });
  };

  /* ---------- name, max time, options ---------- */

  const name = h("input", { type: "text", maxlength: 60, value: draft.name, placeholder: t("sequenceName"), autocomplete: "off",
    oninput: (event) => (draft.name = event.target.value) });
  const limitField = (label, value, max) => h("input", {
    type: "number", inputmode: "numeric", min: 0, max, placeholder: "0", value: value || "", "aria-label": `${t("maxTime")}: ${label}`,
    oninput: () => {
      draft.limitSec = Math.max(0, Number(hours.value) * 3600 + Number(limitMinutes.value) * 60);
      refresh();
    },
  });
  const hours = limitField(t("hours"), Math.floor(draft.limitSec / 3600), 23);
  const limitMinutes = limitField(t("minutes"), Math.round((draft.limitSec % 3600) / 60), 59);

  const keepGoing = h("button", {
    class: "icon-button toggle", type: "button", "aria-label": t("continueAtEnd"), title: t("continueAtEnd"),
    "aria-pressed": String(draft.continueAtEnd),
    onclick: () => {
      draft.continueAtEnd = !draft.continueAtEnd;
      keepGoing.setAttribute("aria-pressed", String(draft.continueAtEnd));
      keepGoingNote.textContent = t(draft.continueAtEnd ? "continuesAtEnd" : "stopsAtEnd");
    },
  }, icon("keepgoing"));
  const keepGoingNote = h("span", {}, t(draft.continueAtEnd ? "continuesAtEnd" : "stopsAtEnd"));

  const deleteButton = preset?.id && h("button", {
    class: "icon-button delete-button", type: "button", "aria-label": t("deleteSequence"), title: t("deleteSequence"),
    onclick: async () => {
      if (!(await confirmDialog(t("confirmDelete", { name: preset.name || t("untitled") }), t("delete")))) return;
      onDelete();
      dialog.close();
    },
  }, icon("trash"));

  /* ---------- window ---------- */

  const save = () => {
    const missing = draft.parts.find((part) => !part.transition && !part.auto && !(part.seconds > 0));
    if (!draft.parts.some((part) => !part.transition)) return void (error.textContent = t("needSections"));
    if (missing) {
      error.textContent = t("needTime");
      rows.get(missing.id).minutes.focus();
      return;
    }
    onSave(createSequence({ ...draft, parts: draft.parts.filter((part) => !part.transition || part.auto || part.seconds > 0) }));
    dialog.close();
  };

  const dialog = openDialog({
    title: preset?.id ? t("editSequence") : t("newSequence"),
    className: "dialog-large editor",
    onClose: () => sorter.destroy(),
    guard: async () =>
      JSON.stringify(createSequence(draft)) === original || confirmDialog(t("confirmDiscard"), t("discard")),
    body: [
      h("div", { class: "editor-top" },
        h("label", { class: "field editor-name" }, t("sequenceName"), name),
        h("div", { class: "field" }, t("maxTime"),
          h("span", { class: "time-pair" }, hours, "h", limitMinutes, "min")),
        h("label", { class: "field" }, t("startTime"),
          h("input", { type: "time", value: draft.startTime, oninput: (event) => (draft.startTime = event.target.value) })),
        h("div", { class: "editor-option" }, keepGoing, keepGoingNote),
        deleteButton),
      h("div", { class: "editor-heading" },
        h("h3", {}, t("sections")),
        summary,
        h("button", { class: "icon-button", type: "button", "aria-label": t("addSection"), title: t("addSection"), onclick: addSection }, icon("plus"))),
      list,
    ],
    footer: [error, fillButton, h("button", { class: "button button-primary", type: "button", onclick: save }, t("save"))],
  });
  draw();
  if (!preset) name.focus();
}
