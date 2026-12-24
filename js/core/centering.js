// Fonts place digits a little off the middle of their line, and ":" low, next to
// the baseline. Each device has its own font, so measure it once and let the
// styles correct both (--digit-shift, --colon-lift; see .timer-digits, .colon).

const SIZE = 200; // px; only the proportions matter

function measure(font) {
  const context = document.createElement("canvas").getContext("2d");
  context.font = font;
  const middle = (text) => {
    const box = context.measureText(text);
    return (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2 / SIZE; // above the baseline
  };
  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = context.measureText("0");
  return { digit: middle("0"), colon: middle(":"), line: (up - down) / 2 / SIZE };
}

export function centerDigits() {
  const root = document.documentElement;
  const set = (name, value) => Number.isFinite(value) && root.style.setProperty(name, `${value.toFixed(4)}em`);
  const big = measure(`700 ${SIZE}px ${getComputedStyle(root).getPropertyValue("--digits")}`);
  const text = measure(`400 ${SIZE}px ${getComputedStyle(document.body).fontFamily}`);
  set("--digit-shift", big.digit - big.line);
  set("--digit-colon-lift", big.digit - big.colon);
  set("--text-colon-lift", text.digit - text.colon);
}
