import { h, icon, iconButton } from "../core/dom.js";
import { confirmDialog } from "../core/dialog.js";
import { language, t } from "../core/i18n.js";
import { scrollText } from "../core/scroll_text.js";
import { buildReport } from "../data/report.js";
import { ReportStore } from "../data/report_store.js";
import { reportFileName, reportPdf } from "../export/report_pdf.js";
import { menuSection } from "./menu.js";

const MIN_MS = 60 * 1000; // cleared or replaced sooner than this: only a test

// On phones and tablets the file itself goes to the share sheet: there, a download link
// would share its address ("blob:https://…") along with the PDF.
async function download(report) {
  const name = reportFileName(report, { t });
  const file = new File([reportPdf(report, { t, locale: language })], name, { type: "application/pdf" });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] });
    } catch (error) {
      if (error.name === "AbortError") return; // closed without choosing
    }
  }
  const url = URL.createObjectURL(file);
  const link = h("a", { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// Saves a report of every sequence that ends, however it ends, and offers the PDF.
// The menu keeps the last ones, so closing the offer loses nothing.
export function setupReports(app) {
  const { bus, storage, menuSections } = app;
  const reports = new ReportStore({ bus, storage });

  bus.on("run:ended", async ({ sequence, run, replaced }) => {
    if (sequence.parts.filter((part) => !part.transition).length < 2) return; // a simple timer
    if (replaced && run.endedAt - run.startedAt < MIN_MS) return;
    const report = buildReport({ sequence, run });
    reports.save(report);
    if (replaced) return;
    if (await confirmDialog(t("reportSaved"), t("download"), { title: t("reportReady"), cancelLabel: t("notNow") })) download(report);
  });

  const row = (report) => {
    const name = report.name || t("untitled");
    const date = new Date(report.startedAt).toLocaleDateString(language, { day: "numeric", month: "short", year: "numeric" });
    const button = (iconName, label, onclick) => iconButton(iconName, label, onclick, { "aria-label": `${label}: ${name}, ${date}` });
    return h("li", { class: "preset-row report-row" },
      scrollText("preset-name", name),
      h("span", { class: "preset-time" }, date),
      button("load", t("downloadPdf"), () => download(report)),
      button("trash", t("delete"), async () => {
        if (await confirmDialog(t("confirmDelete", { name: `${name}, ${date}` }), t("delete"))) reports.remove(report.id);
      }));
  };

  // The list opens in the panel beside the menu, with room for all of them.
  const openList = async () => {
    if (!(await app.panel.dismiss())) return; // unsaved changes in the editor
    const list = h("ol", { class: "preset-list report-list" });
    const empty = h("p", { class: "hint" }, t("noReports"));
    const draw = () => {
      list.replaceChildren(...reports.all().map(row));
      list.hidden = !reports.all().length;
      empty.hidden = !list.hidden;
    };
    draw();
    const stopListening = bus.on("reports:changed", draw);
    app.panel.open({ title: t("reports"), body: [list, empty], onClose: stopListening });
  };

  menuSections.push({
    order: 3,
    render: () => menuSection(t("reports"), {
      children: h("button", { class: "button file-button", type: "button", onclick: openList }, icon("report"), t("viewReports")),
    }),
  });
}
