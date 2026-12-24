import { h, icon } from "../core/dom.js";
import { language, setLanguage, t } from "../core/i18n.js";

// App language, at the bottom of the menu.
export function setupLanguage({ menuFooter }) {
  menuFooter.push(() =>
    h("label", { class: "language", title: t("language") }, icon("language"),
      h("select", { "aria-label": t("language"), onchange: (event) => setLanguage(event.target.value) },
        h("option", { value: "es", selected: language === "es" }, "Español"),
        h("option", { value: "en", selected: language === "en" }, "English"))));
}
