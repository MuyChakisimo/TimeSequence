import { difference, reportTotals } from "../data/report.js";
import { formatClock, formatDuration } from "../core/time.js";
import { PAGE, PdfWriter, wrapText } from "./pdf_writer.js";

const LEFT = 54;
const RIGHT = PAGE.width - 54;
const BOTTOM = PAGE.height - 60;
const PLANNED = RIGHT - 90; // right edge of each column of times
const DIFFERENCE = RIGHT - 8;
const TITLES = PLANNED - 80 - LEFT; // width for the titles
const SIZE = 11;
const LINE = 14;

// 75 -> "+1:15", -120 -> "–2:00"
const signed = (seconds) => `${seconds > 0 ? "+" : seconds < 0 ? "–" : ""}${formatDuration(Math.abs(seconds))}`;

// The report as a PDF: sequence, date, and a table of title | length | time over or under.
// `t` and `locale` are given, so this file does not depend on the page.
export function reportPdf(report, { t, locale }) {
  const name = report.name || t("untitled");
  const pdf = new PdfWriter({ title: `${t("report")}: ${name}` });
  const day = new Date(report.startedAt).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  let y = 72;

  for (const line of wrapText(name, 20, RIGHT - LEFT, true)) {
    pdf.text(line, LEFT, y, { size: 20, bold: true });
    y += 25;
  }
  pdf.text(day.charAt(0).toUpperCase() + day.slice(1), LEFT, y, { size: 12 });
  pdf.text(`${formatClock(report.startedAt)} – ${formatClock(report.endedAt)}`, LEFT, y + 17, { size: 12, gray: 0.4 });
  y += 38;

  const heading = () => {
    pdf.box(LEFT, y, RIGHT - LEFT, 24, 0.9);
    pdf.text(t("reportPart"), LEFT + 8, y + 16, { size: 10, bold: true });
    pdf.text(t("reportPlanned"), PLANNED, y + 16, { size: 10, bold: true, right: true });
    pdf.text(t("reportDifference"), DIFFERENCE, y + 16, { size: 10, bold: true, right: true });
    y += 24;
  };
  const row = (title, planned, change, bold = false) => {
    const lines = wrapText(title, SIZE, TITLES, bold);
    const height = lines.length * LINE + 10;
    if (y + height > BOTTOM) {
      pdf.addPage();
      y = 54;
      heading();
    }
    lines.forEach((line, i) => pdf.text(line, LEFT + 8, y + 16 + i * LINE, { size: SIZE, bold }));
    pdf.text(formatDuration(planned), PLANNED, y + 16, { size: SIZE, bold, right: true });
    pdf.text(change === null ? "—" : signed(change), DIFFERENCE, y + 16, { size: SIZE, bold, right: true });
    y += height;
    pdf.box(LEFT, y, RIGHT - LEFT, 0.5, 0.8);
  };

  heading();
  for (const part of report.rows) row(part.title || t("untitled"), part.planned, difference(part));
  if (report.gaps) row(`${t("transitions")} (${report.gaps.count})`, report.gaps.planned, difference(report.gaps));
  const totals = reportTotals(report);
  row(t("total"), totals.planned, totals.difference, true);
  if (report.pausedSec) pdf.text(`${t("reportPaused")}: ${formatDuration(report.pausedSec)}`, LEFT + 8, y + 18, { size: 10, gray: 0.4 });

  return pdf.build();
}

// "2-8 de noviembre - 2026-11-05.pdf", with the date as on this device
export function reportFileName(report, { t }) {
  const date = new Date(report.startedAt);
  const two = (value) => String(value).padStart(2, "0");
  const name = (report.name || t("untitled")).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return `${name} - ${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}.pdf`;
}
