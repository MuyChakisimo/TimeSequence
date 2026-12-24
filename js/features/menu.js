import { h, icon, slot } from "../core/dom.js";
import { frame, openDialog } from "../core/dialog.js";
import { t } from "../core/i18n.js";
import { VERSION } from "../version.js";

const AUTHOR = "Omar Rivas";

// The menu, with room for one panel beside it (on small screens, over it).
// Features add their own block with app.menuSections.push({ order, render, onClose })
// and open the panel with app.panel.open(...), which takes what openDialog takes.
export function setupMenu(app) {
  const { bus, menuSections, menuFooter } = app;
  let menu = null;
  let panel = null; // { guard, close }

  app.panel = {
    // Closes the panel, unless the user wants to keep unsaved changes.
    async dismiss() {
      if (panel?.guard && !(await panel.guard())) return false;
      panel?.close();
      return true;
    },

    open({ title, body, footer, className = "", guard, onClose }) {
      if (!menu) open();
      panel?.close();
      const el = h("section", { class: `side-panel ${className}`, "aria-label": title, tabindex: -1 },
        frame({ title, body, footer, onDismiss: () => app.panel.dismiss() }));
      const close = () => {
        if (panel?.close !== close) return;
        panel = null;
        el.remove();
        onClose?.();
      };
      panel = { guard, close };
      menu.el.append(el);
      el.focus();
      return { el, close };
    },
  };

  const open = () => {
    menu = openDialog({
      title: t("menu"),
      className: "drawer",
      guard: () => app.panel.dismiss(),
      onClose: () => {
        panel?.close();
        menu = null;
        menuSections.forEach((section) => section.onClose?.());
      },
      body: [...menuSections].sort((a, b) => a.order - b.order).map((section) => section.render(() => menu?.dismiss())),
      footer: [
        h("p", { class: "menu-credits" }, t("version", { version: VERSION }), h("br"), t("createdBy", { name: AUTHOR })),
        menuFooter.map((render) => render()),
      ],
    });
    menu.el.addEventListener("click", (event) => {
      if (event.target === menu?.el) menu.dismiss();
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
