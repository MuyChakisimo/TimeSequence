import { h } from "../core/dom.js";
import { language, setLanguage, t } from "../core/i18n.js";
import { menuSection } from "./menu.js";

export function setupSettings({ menuSections }) {
  menuSections.push({
    order: 3,
    render: () => menuSection(t("settings"), {
      children: h("label", { class: "setting-row" }, t("language"),
        h("select", { onchange: (event) => setLanguage(event.target.value) },
          h("option", { value: "es", selected: language === "es" }, "Español"),
          h("option", { value: "en", selected: language === "en" }, "English"))),
    }),
  });
}
