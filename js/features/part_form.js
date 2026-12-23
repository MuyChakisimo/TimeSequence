import { h } from "../core/dom.js";
import { t } from "../core/i18n.js";
import { SECTIONS } from "../engine/sequence.js";

const LABELS = { none: "sectionNone", tesoros: "sectionTesoros", maestros: "sectionMaestros", vida: "sectionVida" };

export const sectionSelect = (value = "none", onchange) =>
  h("select", { "aria-label": t("section"), onchange },
    SECTIONS.map((id) => h("option", { value: id, selected: id === value }, t(LABELS[id]))));

export const numberInput = (value, label, max, oninput) =>
  h("input", { type: "number", inputmode: "numeric", min: 0, max, value: value || "", placeholder: "0", "aria-label": label, oninput });

// Fields for one part. `read()` returns the values, or null if the time is missing.
export function createPartForm(part = {}, { simple = false, timeOnly = false } = {}) {
  const title = h("input", { type: "text", maxlength: 80, value: part.title ?? "", autocomplete: "off" });
  const minutes = numberInput(Math.floor((part.seconds ?? 0) / 60), t("minutes"), 600);
  const seconds = numberInput((part.seconds ?? 0) % 60, t("seconds"), 59);
  const section = sectionSelect(part.section);
  const auto = h("input", { type: "checkbox", checked: Boolean(part.auto) });
  const time = h("div", { class: "field-row" },
    h("label", { class: "field" }, t("minutes"), minutes),
    h("label", { class: "field" }, t("seconds"), seconds));
  const error = h("p", { class: "form-error", role: "alert" });

  const syncAuto = () => (time.hidden = auto.checked);
  auto.addEventListener("change", syncAuto);
  syncAuto();

  const full = !simple && !timeOnly;
  const el = h("div", { class: "form" },
    !timeOnly && h("label", { class: "field" }, t("title"), title),
    time,
    full && h("label", { class: "check" }, auto, t("autoFill")),
    full && h("label", { class: "field" }, t("section"), section),
    error);

  return {
    el,
    read() {
      const total = Number(minutes.value) * 60 + Number(seconds.value);
      if (!auto.checked && !(total > 0)) {
        error.textContent = t("needTime");
        minutes.focus();
        return null;
      }
      if (timeOnly) return { seconds: total };
      return { title: title.value.trim() || t("untitled"), seconds: total, auto: auto.checked, section: section.value };
    },
  };
}
