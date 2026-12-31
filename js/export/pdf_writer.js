// Writes simple PDFs: text in Helvetica, lines and filled boxes. Every PDF reader has
// that font, so nothing is embedded. Measures are in points from the top left.

export const PAGE = { width: 612, height: 792 }; // Letter

// Widths of the characters from " " to "~", in thousandths of the font size
const WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556,
  556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const WIDE = { "–": 556, "—": 1000, "…": 1000 };
const BOLD = 1.08; // bold letters are about this much wider
const boldWidth = (char, width) => (char === ":" ? 333 : /[\d+–—]/.test(char) ? width : width * BOLD); // times are exact, to line up

// Characters that the PDF's Windows encoding keeps in another place
const SPECIAL = { "€": 0x80, "…": 0x85, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97 };
const plain = (char) => char.normalize("NFD")[0];

function encode(text) {
  return [...text.normalize("NFC").replace(/\s/g, " ")].map((char) => {
    const code = SPECIAL[char] ?? char.codePointAt(0);
    const fits = char in SPECIAL || (code >= 32 && code < 127) || (code >= 160 && code < 256);
    const byte = fits ? code : plain(char).codePointAt(0) < 127 && plain(char) >= " " ? plain(char).codePointAt(0) : 63; // "?"
    const letter = String.fromCharCode(byte);
    return /[()\\]/.test(letter) ? `\\${letter}` : letter;
  }).join("");
}

export function textWidth(text, size, bold = false) {
  const units = [...text].reduce((total, char) => {
    const width = WIDE[char] ?? WIDTHS[plain(char).charCodeAt(0) - 32] ?? 600;
    return total + (bold ? boldWidth(char, width) : width);
  }, 0);
  return (units / 1000) * size;
}

// Splits a text into lines that fit
export function wrapText(text, size, width, bold = false) {
  const lines = [""];
  for (let word of text.split(/\s+/).filter(Boolean)) {
    const joined = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (textWidth(joined, size, bold) <= width) {
      lines[lines.length - 1] = joined;
      continue;
    }
    if (lines.at(-1)) lines.push("");
    while (textWidth(word, size, bold) > width && word.length > 1) { // one endless word
      let end = word.length - 1;
      while (end > 1 && textWidth(word.slice(0, end), size, bold) > width) end--;
      lines[lines.length - 1] = word.slice(0, end);
      lines.push("");
      word = word.slice(end);
    }
    lines[lines.length - 1] = word;
  }
  return lines;
}

const number = (value) => String(Math.round(value * 100) / 100);
const paint = (gray) => `${number(gray)} g`;

export class PdfWriter {
  #pages = [];

  constructor({ title = "" } = {}) {
    this.title = title;
    this.addPage();
  }

  get pageCount() {
    return this.#pages.length;
  }

  addPage() {
    this.#pages.push([]);
  }

  // `y` is the line the letters stand on. gray: 0 black, 1 white; or color: [red, green, blue], 0 to 1.
  text(text, x, y, { size = 11, bold = false, right = false, gray = 0, color = null } = {}) {
    const left = right ? x - textWidth(text, size, bold && !/^[\d:]+$/.test(text)) : x;
    this.#pages.at(-1).push(
      `BT ${color ? `${color.map(number).join(" ")} rg` : paint(gray)} /${bold ? "F2" : "F1"} ${number(size)} Tf ${number(left)} ${number(PAGE.height - y)} Td (${encode(text)}) Tj ET`);
  }

  box(x, y, width, height, gray = 0) {
    this.#pages.at(-1).push(`${paint(gray)} ${number(x)} ${number(PAGE.height - y - height)} ${number(width)} ${number(height)} re f`);
  }

  // The finished file, as bytes
  build() {
    const font = (name) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
    const titleHex = [...`\uFEFF${this.title}`].map((c) => [...Array(c.length)].map((_, i) => c.charCodeAt(i).toString(16).padStart(4, "0")).join("")).join("");
    const first = 6; // number of the first page object; each page is followed by its content
    const objects = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      `<< /Type /Pages /Count ${this.pageCount} /Kids [${this.#pages.map((_, i) => `${first + i * 2} 0 R`).join(" ")}] >>`,
      font("Helvetica"),
      font("Helvetica-Bold"),
      `<< /Title <${titleHex}> >>`,
      ...this.#pages.flatMap((lines, i) => {
        const content = lines.join("\n");
        return [
          `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${first + i * 2 + 1} 0 R >>`,
          `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
        ];
      }),
    ];

    let file = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
    const offsets = objects.map((object, i) => {
      const at = file.length;
      file += `${i + 1} 0 obj\n${object}\nendobj\n`;
      return at;
    });
    const xref = file.length;
    file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    file += offsets.map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("");
    file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return Uint8Array.from(file, (char) => char.charCodeAt(0));
  }
}
