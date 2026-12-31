import { describeReport } from "../data/report.js";
import { formatDuration, formatSigned } from "../core/time.js";
import { PAGE, PdfWriter, wrapText } from "./pdf_writer.js";

const LEFT = 54;
const RIGHT = PAGE.width - 54;
const BOTTOM = PAGE.height - 60;
const PLANNED = RIGHT - 158; // right edge of each column of times
const USED = RIGHT - 88;
const DIFFERENCE = RIGHT - 8;
const TITLES = PLANNED - 60 - LEFT; // width for the titles
const SIZE = 11;
const LINE = 14;
const OVER = [0.78, 0.12, 0.08]; // red
const UNDER = [0.05, 0.5, 0.2]; // green

// The report as a PDF: sequence, date, and a table of title | length | time taken | over or under.
// `t` and `locale` are given, so this file does not depend on the page.
export function reportPdf(report, { t, locale }) {
  const { name, day, hours, lines, paused } = describeReport(report, { t, locale });
  const pdf = new PdfWriter({ title: `${t("report")}: ${name}` });
  let y = 72;

  for (const line of wrapText(name, 20, RIGHT - LEFT, true)) {
    pdf.text(line, LEFT, y, { size: 20, bold: true });
    y += 25;
  }
  pdf.text(day, LEFT, y, { size: 12 });
  pdf.text(hours, LEFT, y + 17, { size: 12, gray: 0.4 });
  y += 38;

  const heading = () => {
    pdf.box(LEFT, y, RIGHT - LEFT, 24, 0.9);
    pdf.text(t("reportPart"), LEFT + 8, y + 16, { size: 10, bold: true });
    pdf.text(t("reportPlanned"), PLANNED, y + 16, { size: 10, bold: true, right: true });
    pdf.text(t("reportUsed"), USED, y + 16, { size: 10, bold: true, right: true });
    pdf.text(t("reportDifference"), DIFFERENCE, y + 16, { size: 10, bold: true, right: true });
    y += 24;
  };
  const row = ({ kind, title, planned, used, change }) => {
    const bold = kind === "total";
    const [indent, gray] = kind === "gap" ? [12, 0.35] : [0, 0];
    const wrapped = wrapText(title, SIZE, TITLES - indent, bold);
    const height = wrapped.length * LINE + 10;
    if (y + height > BOTTOM) {
      pdf.addPage();
      y = 54;
      heading();
    }
    wrapped.forEach((line, i) => pdf.text(line, LEFT + 8 + indent, y + 16 + i * LINE, { size: SIZE, bold, gray }));
    pdf.text(formatDuration(planned), PLANNED, y + 16, { size: SIZE, bold, gray, right: true });
    pdf.text(used === null ? "—" : formatDuration(used), USED, y + 16, { size: SIZE, bold, gray, right: true });
    pdf.text(change === null ? "—" : formatSigned(change), DIFFERENCE, y + 16, { size: SIZE, bold, gray, right: true, color: change > 0 ? OVER : change < 0 ? UNDER : null });
    y += height;
    pdf.box(LEFT, y, RIGHT - LEFT, 0.5, 0.8);
  };

  heading();
  lines.forEach(row);
  if (paused) pdf.text(paused, LEFT + 8, y + 18, { size: 10, gray: 0.4 });

  return pdf.build();
}

// "2-8 de noviembre - 2026-11-05.pdf", with the date as on this device
export function reportFileName(report, { t }) {
  const date = new Date(report.startedAt);
  const two = (value) => String(value).padStart(2, "0");
  const name = (report.name || t("untitled")).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return `${name} - ${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}.pdf`;
}
