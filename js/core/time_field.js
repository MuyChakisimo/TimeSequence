import { h, withColons } from "./dom.js";
import { t } from "./i18n.js";

// Hours : minutes : seconds, typed separately. Works in seconds.
// `onInput` gets the new time while the user types.
export function timeField({ label = "", hours = true, onInput = () => {} } = {}) {
  const input = (name, placeholder, max) => h("input", {
    type: "number", inputmode: "numeric", min: 0, max, placeholder,
    "aria-label": label ? `${label}: ${t(name)}` : t(name),
    oninput: () => onInput(get()),
    onfocus: (event) => event.target.select(),
  });
  const h1 = hours && input("hours", "h", 23);
  const min = input("minutes", "m", 599);
  const sec = input("seconds", "s", 59);
  const el = h("span", { class: "time-field" }, hours && [h1, withColons(":")], min, withColons(":"), sec);

  const get = () =>
    Math.max(0, Math.round((Number(h1 ? h1.value : 0) * 60 + Number(min.value)) * 60 + Number(sec.value)));
  const show = (total) => {
    const minutes = Math.floor(total / 60);
    if (h1) h1.value = Math.floor(minutes / 60) || "";
    min.value = (h1 ? minutes % 60 : minutes) || "";
    sec.value = total % 60 || "";
  };

  // 90 minutes become 1 h 30 min once the user moves on
  el.addEventListener("focusout", (event) => {
    if (!el.contains(event.relatedTarget)) show(get());
  });

  return {
    el, get, show,
    get isFocused() { return el.contains(document.activeElement); },
    focus: () => min.focus(),
  };
}
