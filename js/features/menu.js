import { h, icon, slot } from "../core/dom.js";
import { openDialog } from "../core/dialog.js";
import { t } from "../core/i18n.js";
import { VERSION } from "../version.js";

const AUTHOR = "Omar Rivas";

// Features add their own block with app.menuSections.push({ order, render, onClose }).
export function setupMenu({ bus, menuSections }) {
  const open = () => {
    const menu = openDialog({
      title: t("menu"),
      className: "drawer",
      body: [...menuSections].sort((a, b) => a.order - b.order).map((section) => section.render(() => menu.close())),
      footer: h("p", { class: "menu-credits" },
        t("version", { version: VERSION }), h("br"), t("createdBy", { name: AUTHOR })),
      onClose: () => menuSections.forEach((section) => section.onClose?.()),
    });
    menu.el.addEventListener("click", (event) => {
      if (event.target === menu.el) menu.close();
    });
  };

  slot("menu").append(
    h("button", { class: "icon-button", type: "button", "aria-label": t("menu"), title: t("menu"), onclick: open }, icon("menu")),
  );
  bus.on("menu:open", open);
}

// The common look of a menu block.
export const menuSection = (title, { action, children }) =>
  h("section", { class: "menu-section" }, h("div", { class: "menu-heading" }, h("h3", {}, title), action), children);
