import { h, icon } from "../core/dom.js";
import { confirmDialog } from "../core/dialog.js";
import { language, t } from "../core/i18n.js";
import { scrollText } from "../core/scroll_text.js";
import { buildReport } from "../data/report.js";
import { ReportStore } from "../data/report_store.js";
import { reportFileName, reportPdf } from "../export/report_pdf.js";
import { menuSection } from "./menu.js";

const MIN_MS = 60 * 1000; // cleared or replaced sooner than this: only a test

function download(report) {
  const url = URL.createObjectURL(new Blob([reportPdf(report, { t, locale: language })], { type: "application/pdf" }));
  const link = h("a", { href: url, download: reportFileName(report, { t }) });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// Saves a report of every sequence that ends, however it ends, and offers the PDF.
// The menu keeps the last ones, so closing the offer loses nothing.
export function setupReports({ bus, storage, menuSections }) {
  const reports = new ReportStore({ bus, storage });

  bus.on("run:ended", async ({ sequence, run, replaced }) => {
    if (sequence.parts.filter((part) => !part.transition).length < 2) return; // a simple timer
    if (replaced && run.endedAt - run.startedAt < MIN_MS) return;
    const report = buildReport({ sequence, run });
    reports.save(report);
    if (replaced) return;
    if (await confirmDialog(t("reportSaved"), t("downloadPdf"), { title: t("reportReady"), cancelLabel: t("notNow") })) download(report);
  });

  const row = (report) => {
    const name = report.name || t("untitled");
    const date = new Date(report.startedAt).toLocaleDateString(language, { day: "numeric", month: "short" });
    const button = (iconName, label, onclick) =>
      h("button", { class: "icon-button", type: "button", "aria-label": `${label}: ${name}, ${date}`, title: label, onclick }, icon(iconName));
    return h("li", { class: "preset-row report-row" },
      scrollText("preset-name", name),
      h("span", { class: "preset-time" }, date),
      button("load", t("downloadPdf"), () => download(report)),
      button("trash", t("delete"), async () => {
        if (await confirmDialog(t("confirmDelete", { name: `${name}, ${date}` }), t("delete"))) reports.remove(report.id);
      }));
  };

  let redraw = null; // only while the menu is open
  bus.on("reports:changed", () => redraw?.());

  menuSections.push({
    order: 3,
    onClose: () => (redraw = null),
    render() {
      const list = h("ol", { class: "preset-list report-list" });
      const empty = h("p", { class: "hint" }, t("noReports"));
      redraw = () => {
        list.replaceChildren(...reports.all().map(row));
        list.hidden = !reports.all().length;
        empty.hidden = !list.hidden;
      };
      redraw();
      return menuSection(t("reports"), { children: [list, empty] });
    },
  });
}
