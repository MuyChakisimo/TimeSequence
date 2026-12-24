// A small PDF text reader for the meeting workbook. No library needed.
//
// It understands ordinary (not encrypted, not compressed-index) PDFs with
// Deflate page streams, and prefers the "ActualText" the publisher embeds,
// which has the right accents. Anything else yields little or no text and the
// import window offers pasting instead.

const windows1252 = new TextDecoder("windows-1252");

// One character per byte, so positions match and the UTF-16 in ActualText survives
function toBinaryText(bytes) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  return text;
}

export async function readPdfText(buffer) {
  const bytes = new Uint8Array(buffer);
  const raw = toBinaryText(bytes);
  if (!raw.startsWith("%PDF")) return "";

  const objects = indexObjects(raw);
  const pages = [];
  for (const pageId of listPages(objects)) {
    const dict = objects.get(pageId).dict;
    const fonts = readFonts(objects, dict);
    let content = "";
    const list = /\/Contents\s*(\[[^\]]*\]|\d+ \d+ R)/.exec(dict)?.[1] || "";
    for (const [, id] of list.matchAll(/(\d+) \d+ R/g)) content += `${await inflate(bytes, objects.get(id))}\n`;
    pages.push(readContent(content, fonts));
  }
  return pages.join("\f"); // form feed: the parser needs to know the pages
}

function indexObjects(raw) {
  const objects = new Map();
  const pattern = /(\d+) 0 obj\b/g;
  let match;
  while ((match = pattern.exec(raw))) {
    const bodyStart = pattern.lastIndex;
    const end = raw.indexOf("endobj", bodyStart);
    const stream = /stream\r?\n/g;
    stream.lastIndex = bodyStart;
    const found = stream.exec(raw);
    const hasStream = found && found.index < (end < 0 ? raw.length : end);
    const dict = raw.slice(bodyStart, hasStream ? found.index : end < 0 ? undefined : end);
    const entry = { dict };
    if (hasStream) {
      entry.start = stream.lastIndex;
      const length = /\/Length (\d+)(?! \d+ R)/.exec(dict);
      entry.end = length ? entry.start + Number(length[1]) : raw.indexOf("endstream", entry.start);
      pattern.lastIndex = entry.end;
    } else if (end > 0) {
      pattern.lastIndex = end;
    }
    objects.set(match[1], entry);
  }
  return objects;
}

function listPages(objects) {
  const pages = [];
  const seen = new Set();
  const visit = (id) => {
    if (seen.has(id) || !objects.has(id)) return;
    seen.add(id);
    const { dict } = objects.get(id);
    const kids = /\/Kids\s*\[([^\]]*)\]/.exec(dict);
    if (kids) for (const [, kid] of kids[1].matchAll(/(\d+) \d+ R/g)) visit(kid);
    else if (/\/Type\s*\/Page\b/.test(dict)) pages.push(id);
  };
  for (const { dict } of objects.values()) {
    const root = /\/Type\s*\/Catalog\b/.test(dict) && /\/Pages (\d+) \d+ R/.exec(dict);
    if (root) visit(root[1]);
  }
  return pages;
}

async function inflate(bytes, object) {
  if (!object?.start) return "";
  const data = bytes.subarray(object.start, object.end);
  if (!/FlateDecode/.test(object.dict)) return toBinaryText(data);
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate"));
  return toBinaryText(new Uint8Array(await new Response(stream).arrayBuffer()));
}

// Character widths, needed to tell a gap between words from normal spacing.
function readFonts(objects, pageDict) {
  const follow = (dict, key) => {
    const ref = new RegExp(`/${key} (\\d+) \\d+ R`).exec(dict);
    return ref ? (objects.get(ref[1])?.dict ?? "") : dict;
  };
  const resources = follow(pageDict, "Resources");
  const inline = /\/Font\s*<<([^>]*)>>/.exec(resources)?.[1];
  const table = inline ?? follow(resources, "Font");
  const fonts = {};
  for (const [, name, id] of table.matchAll(/\/([\w.+-]+) (\d+) \d+ R/g)) {
    const dict = objects.get(id)?.dict ?? "";
    const widths = /\/Widths\s*\[([^\]]*)\]/.exec(dict) ?? /\[([^\]]*)\]/.exec(follow(dict, "Widths"));
    fonts[name] = {
      first: Number(/\/FirstChar (\d+)/.exec(dict)?.[1] ?? 0),
      widths: widths ? widths[1].trim().split(/\s+/).map(Number) : [],
    };
  }
  return fonts;
}

const unescape = (text) =>
  text.replace(/\\(\d{1,3}|\r\n|[\s\S])/g, (_, c) => {
    if (/^\d/.test(c)) return String.fromCharCode(parseInt(c, 8));
    return { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", "\n": "", "\r": "", "\r\n": "" }[c] ?? c;
  });

function decodeActual(text) {
  if (!text.startsWith("\xFE\xFF")) return text;
  let out = "";
  for (let i = 2; i + 1 < text.length; i += 2) out += String.fromCharCode(text.charCodeAt(i) * 256 + text.charCodeAt(i + 1));
  return out;
}

const toUnicode = (codes) =>
  windows1252.decode(Uint8Array.from(codes, (c) => c.charCodeAt(0)));

function readContent(content, fonts) {
  const token = /\/ActualText\s*\(((?:\\[\s\S]|[^\\)])*)\)|\((?:\\[\s\S]|[^\\)])*\)|\/[\w.+-]+|-?\d*\.?\d+|\[|\]|[A-Za-z'"*]+/g;
  let stack = [];
  let actual = null;
  let font = { first: 0, widths: [] };
  let fontSize = 1, scale = 1, spacing = 0, x = 0, y = 0, lineX = 0;
  let endX = null, endY = null, out = "";

  const show = (items) => {
    let codes = "", width = 0;
    for (const item of items) {
      if (typeof item === "number") { width -= item / 1000; continue; }
      codes += item;
      for (const c of item) width += (font.widths[c.charCodeAt(0) - font.first] || 0) / 1000 + spacing / fontSize;
    }
    const size = fontSize * scale;
    const text = actual ?? toUnicode(codes);
    actual = null;
    if (text) {
      if (endY !== null && (Math.abs(y - endY) > size * 0.4 || x < endX - size)) out += "\n";
      else if (endX !== null && x - endX > size * 0.12) out += " ";
      out += text;
      endY = y;
      endX = x + width * size;
    }
    x += width * size;
  };

  let match;
  while ((match = token.exec(content))) {
    const tok = match[0];
    if (match[1] !== undefined) { actual = decodeActual(unescape(match[1])); continue; }
    if (tok[0] === "(") { stack.push(unescape(tok.slice(1, -1))); continue; }
    if (/^[-.\d]/.test(tok)) { stack.push(Number(tok)); continue; }
    if (tok[0] === "/") { stack.push(tok); continue; }
    if (tok === "[" || tok === "]") continue;

    if (tok === "Tf") { font = fonts[String(stack.at(-2)).slice(1)] ?? font; fontSize = stack.at(-1) || 1; }
    else if (tok === "Tc") spacing = stack.at(-1) || 0;
    else if (tok === "Tm") { [scale, , , , x, y] = stack.slice(-6); lineX = x; }
    else if (tok === "Td" || tok === "TD") { lineX += stack.at(-2) * scale; x = lineX; y += stack.at(-1) * scale; }
    else if (tok === "Tj" || tok === "TJ") show(stack.filter((v) => typeof v === "number" || v[0] !== "/"));
    stack = [];
  }
  return out;
}
