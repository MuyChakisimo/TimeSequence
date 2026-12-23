import { h } from "../core/dom.js";
import { openDialog } from "../core/dialog.js";
import { t } from "../core/i18n.js";
import { readPdfText } from "../import/pdf_text.js";
import { parseProgram } from "../import/program_parser.js";
import { createMeetingTemplate } from "../data/default_template.js";

export function setupPdfImport({ bus, templates, menuItems }) {
  // Limit, transitions and start time come from the saved meeting template.
  const review = (week) => {
    const base = templates.get("meeting") ?? createMeetingTemplate();
    bus.emit("template:edit", {
      name: week.name || base.name,
      limitSec: base.limitSec,
      gapSec: base.gapSec,
      startTime: base.startTime,
      parts: week.parts,
    });
  };

  const open = () => {
    const status = h("p", { class: "form-error", role: "alert" });
    const weeks = h("div", { class: "week-list" });
    const paste = h("textarea", { rows: 5 });
    const pick = (week) => { dialog.close(); review(week); };

    const show = (text) => {
      const found = parseProgram(text);
      status.textContent = found.length ? "" : t("importFailed");
      weeks.replaceChildren();
      if (found.length === 1) pick(found[0]);
      else if (found.length) {
        weeks.append(h("h3", {}, t("chooseWeek")), ...found.map((week, i) =>
          h("button", { class: "button button-wide", type: "button", onclick: () => pick(week) }, week.name || `${i + 1}`)));
      }
    };

    const file = h("input", {
      type: "file",
      accept: "application/pdf,.pdf",
      class: "visually-hidden",
      onchange: async () => {
        if (!file.files[0]) return;
        status.textContent = t("reading");
        try {
          show(await readPdfText(await file.files[0].arrayBuffer()));
        } catch (error) {
          console.error("PDF import failed", error);
          status.textContent = t("importFailed");
        }
        file.value = "";
      },
    });

    const dialog = openDialog({
      title: t("importPdf"),
      body: h("div", { class: "form" },
        h("p", {}, t("importHelp")),
        h("label", { class: "button button-primary file-button" }, t("choosePdf"), file),
        status,
        weeks,
        h("label", { class: "field" }, t("orPaste"), paste),
        h("button", { class: "button", type: "button", onclick: () => show(paste.value) }, t("readText"))),
    });
  };

  menuItems.push({
    group: "templates",
    order: 3,
    render: (closeMenu) =>
      h("button", { class: "button button-wide", type: "button", onclick: () => { closeMenu(); open(); } }, t("importPdf")),
  });
}
