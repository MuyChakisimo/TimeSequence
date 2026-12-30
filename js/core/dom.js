// h("button", { class: "btn", onclick: fn }, "Text", childNode)
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);

  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else if (key === "class") el.className = value;
    else if (key === "value" || key === "checked") el[key] = value;
    else el.setAttribute(key, value === true ? "" : value);
  }

  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

// "4:40" as text with every ":" raised to the middle of the digits
export const withColons = (text) =>
  text.split(/(:)/).map((piece) => (piece === ":" ? h("span", { class: "colon" }, piece) : piece));

// Touches the page only when the text really changes
export function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

// A mouse or finger leaves the button at once, so the space bar stays free for
// play/pause. With the keyboard it keeps its place.
export const dropFocus = (event) => event.detail && document.activeElement?.blur();

// A button with only an icon. `label` is read aloud and shown on hover.
export const iconButton = (name, label, onclick, { className = "", ...props } = {}) =>
  h("button", { class: `icon-button ${className}`.trim(), type: "button", "aria-label": label, title: label, onclick, ...props }, icon(name));

// An on/off switch. The label is a word or an icon.
export function switchButton({ label, name, on, onchange }) {
  const button = h("button", { class: "switch", type: "button", role: "switch", "aria-label": name, title: name,
    onclick: () => onchange(button.getAttribute("aria-checked") !== "true") },
    label, h("span", { class: "switch-track" }));
  button.setAttribute("aria-checked", String(on));
  return button;
}

export const slot = (name) => document.querySelector(`[data-slot="${name}"]`);

const ICONS = {
  menu: "M4 6h16M4 12h16M4 18h16",
  plus: "M12 5v14M5 12h14",
  plusminus: "M3.5 7.5h8M7.5 3.5v8M12.5 17h8M18.5 4.5l-13 15",
  pencil: "M4 20l1-4.5L16.5 4a2 2 0 0 1 3 0l.5.5a2 2 0 0 1 0 3L8.5 19 4 20zM14.5 6l3.5 3.5",
  trash: "M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5",
  load: "M12 4v11M7.5 10.5L12 15l4.5-4.5M4 19.5h16",
  keepgoing: "M7.5 8.5a3.5 3.5 0 1 0 0 7c3 0 6-7 9-7a3.5 3.5 0 1 1 0 7c-3 0-6-7-9-7z",
  grip: "M5 8.5h14M5 15.5h14",
  upload: "M12 15V4M7.5 8.5L12 4l4.5 4.5M4 15v4.5h16V15",
  report: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6",
  warning: "M12 4L2.5 20h19zM12 10v4.5M12 17.3v.2",
  // A speech bubble with Áあ
  language: "M4 3h16a1.5 1.5 0 0 1 1.5 1.5v12A1.5 1.5 0 0 1 20 18h-6.5l-3 3.5v-3.5H4a1.5 1.5 0 0 1-1.5-1.5v-12A1.5 1.5 0 0 1 4 3zM5 14l2.8-7 2.8 7M6 11.7h3.6M8 4.9l1-1M13 8.5h5.5M15.2 6.5c-.2 3 0 5.5.8 7.5M17.5 9.8c-.6 2.3-2 4.2-3.3 4.2-1.5 0-1.2-2.6 1.3-3.1 2.3-.4 3.7.6 3.5 1.9-.1.9-.8 1.4-1.7 1.6",
  // Auto: stretches and shrinks. Manual: a finger tapping. Up: counts up.
  auto: "M3 5v14M21 5v14M6.5 12h11M9.5 8.5L6 12l3.5 3.5M14.5 8.5L18 12l-3.5 3.5",
  manual: "M9 11.5V5.2a1.7 1.7 0 0 1 3.4 0v5.3l4.9 1a2.2 2.2 0 0 1 1.7 2.5l-.7 4a3.4 3.4 0 0 1-3.3 2.8h-2.7a3.8 3.8 0 0 1-3-1.4L5 14.6a1.5 1.5 0 0 1 2.2-2L9 14.2zM6.6 7.3a4.4 4.4 0 1 1 8.2 0",
  transition: "M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4",
  up: "M12 20V5M6 11l6-6 6 6",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  stop: "M6 6h12v12H6z",
  close: "M6 6l12 12M18 6L6 18",
  play: "M7 4.5v15l12-7.5z",
  pause: "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z",
  next: "M5 5v14l10-7zM16.5 5H19v14h-2.5z",
  prev: "M19 5v14L9 12zM5 5h2.5v14H5z",
};
const FILLED = new Set(["stop", "play", "pause", "next", "prev"]);

export function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", FILLED.has(name) ? "icon icon-filled" : "icon");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg;
}
