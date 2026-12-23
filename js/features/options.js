import { h } from "../core/dom.js";
import { language, setLanguage, t } from "../core/i18n.js";

export function setupOptions({ engine, menuItems }) {
  menuItems.push({
    group: "options",
    order: 1,
    render: () =>
      h("label", { class: "check" },
        h("input", { type: "checkbox", checked: engine.continueAtEnd, onchange: (e) => engine.setContinueAtEnd(e.target.checked) }),
        t("continueAtEnd")),
  }, {
    group: "options",
    order: 2,
    render: () =>
      h("label", { class: "field" }, t("language"),
        h("select", { onchange: (e) => setLanguage(e.target.value) },
          h("option", { value: "es", selected: language === "es" }, "Español"),
          h("option", { value: "en", selected: language === "en" }, "English"))),
  });
}
