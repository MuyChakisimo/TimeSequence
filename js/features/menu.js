import { h, icon, slot } from "../core/dom.js";
import { openDialog } from "../core/dialog.js";
import { t } from "../core/i18n.js";

// Order of the groups. Features add their own rows with app.menuItems.push().
const GROUPS = ["templates", "sequence", "options", "app"];

export function setupMenu({ bus, menuItems }) {
  const open = () => {
    const menu = openDialog({
      title: t("menu"),
      className: "drawer",
      body: GROUPS.map((group) => {
        const items = menuItems.filter((item) => item.group === group).sort((a, b) => a.order - b.order);
        if (!items.length) return null;
        return h("section", { class: "menu-group" },
          h("h3", {}, t(group)),
          items.map((item) => item.render(() => menu.close())));
      }),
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
