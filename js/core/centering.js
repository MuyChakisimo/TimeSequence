// Fonts place digits a little off the middle of their line, and ":" low, next to
// the baseline. Each device has its own font, so measure it once and let the
// styles correct both (--digit-shift, --colon-lift, --plus-middle; see .timer-digits, .colon, .plus).
// The size of the digits is measured too, so the timer can fill its space exactly.

const SIZE = 200; // px; only the proportions matter

function measure(font) {
  const context = document.createElement("canvas").getContext("2d");
  context.font = font;
  const middle = (text) => {
    const box = context.measureText(text);
    return (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2 / SIZE; // above the baseline
  };
  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = context.measureText("0");
  const size = (text) => context.measureText(text);
  const zero = size("0");
  return {
    height: (zero.actualBoundingBoxAscent + zero.actualBoundingBoxDescent) / SIZE,
    width: zero.width / SIZE, colonWidth: size(":").width / SIZE, plusWidth: size("+").width / SIZE,
    digit: middle("0"), colon: middle(":"), plus: middle("+"), line: (up - down) / 2 / SIZE,
  };
}

export function centerDigits() {
  const root = document.documentElement;
  const set = (name, value, unit = "em") => Number.isFinite(value) && root.style.setProperty(name, `${value.toFixed(4)}${unit}`);
  const big = measure(`700 ${SIZE}px ${getComputedStyle(root).getPropertyValue("--digits")}`);
  const text = measure(`400 ${SIZE}px ${getComputedStyle(document.body).fontFamily}`);
  set("--digit-shift", big.digit - big.line);
  set("--digit-colon-lift", big.digit - big.colon);
  set("--digit-middle", big.digit, "");
  set("--plus-middle", big.plus, "");
  if (big.height > 0 && big.width > 0) {
    set("--digit-height", big.height, "");
    set("--digit-width", big.width, "");
    set("--colon-width", big.colonWidth, "");
    set("--plus-width", big.plusWidth, "");
  }
  set("--text-colon-lift", text.digit - text.colon);
}
