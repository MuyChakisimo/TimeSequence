import { h, icon } from "../core/dom.js";
import { openDialog } from "../core/dialog.js";
import { t } from "../core/i18n.js";
import { formatTotal } from "../core/time.js";
import { MEETING_LIMIT, withTransitions } from "../data/meeting.js";
import { buildPlan } from "../engine/planner.js";
import { createSequence } from "../engine/sequence.js";
import { menuSection } from "./menu.js";

// "Import JW Program": pick one or more PDFs, then choose where each week goes.
export function setupProgramImport({ engine, presets, panel, menuSections }) {
  let parseProgram;

  const toSequence = (week) => createSequence({
    name: week.name || t("untitled"),
    limitSec: MEETING_LIMIT,
    parts: withTransitions(week.parts),
  });

  // The PDF reader is only loaded when it is needed
  const readFiles = async (files) => {
    const { readPdfText } = await import("../import/pdf_text.js");
    const weeks = [];
    for (const file of files) {
      try {
        weeks.push(...parseProgram(await readPdfText(await file.arrayBuffer())));
      } catch (error) {
        console.error("Could not read", file.name, error);
      }
    }
    return weeks.map(toSequence);
  };

  const saveAll = (choices) => {
    for (const { sequence, target } of choices) {
      const old = presets.get(target);
      if (!old) {
        presets.save(sequence);
        continue;
      }
      // What's on screen stays as it is, now as its own copy
      if (engine.sequence.sourceId === old.id) engine.edit({ sourceId: "" });
      presets.save({ ...sequence, id: old.id, startTime: old.startTime, continueAtEnd: old.continueAtEnd });
    }
  };

  const choose = async (sequences) => {
    if (await panel.dismiss()) openChooser(panel, sequences, presets.all(), saveAll);
  };

  menuSections.push({
    order: 2,
    render() {
      const status = h("p", { class: "hint", role: "status" });
      const file = h("input", {
        type: "file", accept: "application/pdf,.pdf", multiple: true, class: "visually-hidden",
        onchange: async () => {
          if (!file.files.length) return;
          status.textContent = t("reading");
          ({ parseProgram } = await import("../import/program_parser.js"));
          const sequences = await readFiles([...file.files]);
          file.value = "";
          status.textContent = "";
          if (sequences.length) choose(sequences);
          else openPaste((text) => {
            const pasted = parseProgram(text).map(toSequence);
            if (pasted.length) choose(pasted);
            return pasted.length > 0;
          });
        },
      });
      return menuSection(t("importTitle"), {
        children: [h("label", { class: "button file-button" }, icon("upload"), t("importProgram"), file), status],
      });
    },
  });
}

// Each imported week either becomes a new sequence or replaces a saved one.
function openChooser(panel, sequences, saved, onSave) {
  const items = sequences.map((sequence) => ({ sequence, use: true, target: "" }));
  const replaceAll = h("input", { type: "checkbox", onchange: () => {
    let next = 0;
    items.forEach((item) => {
      item.target = replaceAll.checked && item.use ? (saved[next++]?.id ?? "") : "";
    });
    draw();
  } });
  const list = h("ul", { class: "import-list" });
  const result = h("p", { class: "import-result", role: "status" });
  const saveButton = h("button", { class: "button button-primary", type: "button", onclick: () => {
    onSave(items.filter((item) => item.use));
    view.close();
  } }, t("save"));

  function draw() {
    const taken = new Set(items.filter((item) => item.use).map((item) => item.target));
    list.replaceChildren(...items.map((item) => {
      const plan = buildPlan(item.sequence);
      return h("li", { class: `import-row ${item.use ? "" : "is-off"}` },
        h("label", { class: "check" },
          h("input", { type: "checkbox", checked: item.use, onchange: (event) => {
            item.use = event.target.checked;
            if (!item.use) item.target = "";
            draw();
          } }),
          h("span", {}, h("strong", {}, item.sequence.name), " ", h("span", { class: "hint" }, `${plan.overBy ? "⚠️ " : ""}${formatTotal(plan.total)}`))),
        h("select", { "aria-label": `${item.sequence.name}: ${t("destination")}`, disabled: !item.use, onchange: (event) => {
          item.target = event.target.value;
          replaceAll.checked = false;
          draw();
        } },
          h("option", { value: "", selected: !item.target }, t("addAsNew")),
          saved.map((preset, i) => h("option", {
            value: preset.id,
            selected: item.target === preset.id,
            disabled: item.target !== preset.id && taken.has(preset.id),
          }, t("replaceOne", { name: `${i + 1}. ${preset.name || t("untitled")}` })))));
    }));
    const used = items.filter((item) => item.use);
    const replaced = used.filter((item) => item.target).length;
    result.textContent = t("importResult", { added: used.length - replaced, replaced });
    result.classList.toggle("is-replacing", replaced > 0);
    saveButton.disabled = !used.length;
  }

  const view = panel.open({
    title: t("importProgram"),
    body: [
      h("p", { class: "hint" }, t("importHelp")),
      saved.length > 0 && h("label", { class: "check" }, replaceAll, t("replaceAll")),
      list,
    ],
    footer: [result, saveButton],
  });
  draw();
}

// When a PDF can't be read, its text can be pasted instead.
function openPaste(onText) {
  const text = h("textarea", { rows: 7, "aria-label": t("programText") });
  const error = h("p", { class: "form-error", role: "alert" });
  const dialog = openDialog({
    title: t("importFailedTitle"),
    body: h("div", { class: "form" }, h("p", {}, t("importFailed")), text, error),
    footer: h("button", { class: "button button-primary", type: "button", onclick: () => {
      if (onText(text.value)) dialog.close();
      else error.textContent = t("noPartsFound");
    } }, t("readText")),
  });
}
