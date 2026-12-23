import { h, icon, slot } from "../core/dom.js";
import { openDialog } from "../core/dialog.js";
import { t } from "../core/i18n.js";
import { createPartForm } from "./part_form.js";

export function setupAddTimer({ engine }) {
  const open = () => {
    const form = createPartForm({}, { simple: true });
    const submit = (event) => {
      event.preventDefault();
      const part = form.read();
      if (!part) return;
      engine.addPart(part);
      dialog.close();
    };
    const dialog = openDialog({
      title: t("addTimer"),
      className: "dialog-small",
      body: h("form", { id: "add-timer", onsubmit: submit, novalidate: true }, form.el),
      footer: h("button", { class: "button button-primary", type: "submit", form: "add-timer" }, t("addTimer")),
    });
  };

  slot("add").append(
    h("button", { class: "icon-button", type: "button", "aria-label": t("addTimer"), title: t("addTimer"), onclick: open }, icon("plus")),
  );
}
