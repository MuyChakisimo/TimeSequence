import { h } from "../core/dom.js";
import { openDialog } from "../core/dialog.js";
import { t } from "../core/i18n.js";
import { createPartForm } from "./part_form.js";

// Opens when a box in the sequence is tapped.
export function setupPartEditor({ bus, engine }) {
  bus.on("part:edit", (id) => {
    const part = engine.sequence.parts.find((item) => item.id === id);
    if (!part) return;
    const form = createPartForm(part);
    const submit = (event) => {
      event.preventDefault();
      const changes = form.read();
      if (!changes) return;
      engine.updatePart(id, changes);
      dialog.close();
    };
    const dialog = openDialog({
      title: t("editPart"),
      className: "dialog-small",
      body: h("form", { id: "edit-part", onsubmit: submit, novalidate: true }, form.el),
      footer: [
        h("button", { class: "button button-danger", type: "button", onclick: () => { engine.removePart(id); dialog.close(); } }, t("delete")),
        h("button", { class: "button button-primary", type: "submit", form: "edit-part" }, t("save")),
      ],
    });
  });
}
