import { h } from "../core/dom.js";
import { openDialog } from "../core/dialog.js";
import { t } from "../core/i18n.js";
import { createPartForm } from "./part_form.js";

// Opens when a box in the sequence is tapped.
export function setupPartEditor({ bus, engine }) {
  bus.on("part:edit", (id) => {
    const part = engine.plan.segments.find((item) => item.id === id);
    if (!part) return;
    const isTransition = part.kind === "gap";
    const form = createPartForm(part, { timeOnly: isTransition });
    const submit = (event) => {
      event.preventDefault();
      const changes = form.read();
      if (!changes) return;
      engine.updatePart(id, changes);
      dialog.close();
    };
    const dialog = openDialog({
      title: t(isTransition ? "transition" : "editPart"),
      className: "dialog-small",
      body: h("form", { id: "edit-part", onsubmit: submit, novalidate: true }, form.el),
      footer: [
        h("button", { class: "button button-danger", type: "button", onclick: () => { engine.removePart(id); dialog.close(); } }, t("delete")),
        h("button", { class: "button button-primary", type: "submit", form: "edit-part" }, t("save")),
      ],
    });
  });
}
