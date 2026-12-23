import { h } from "../core/dom.js";
import { confirmDialog } from "../core/dialog.js";
import { t } from "../core/i18n.js";
import { openSequenceForm } from "./sequence_form.js";

// Menu rows that act on the sequence on screen.
export function setupSequenceEditor({ engine, templates, menuItems }) {
  const row = (order, label, action, className = "") => ({
    group: "sequence",
    order,
    render: (closeMenu) =>
      h("button", {
        class: `button button-wide ${className}`,
        type: "button",
        disabled: !engine.sequence.parts.length,
        onclick: () => { closeMenu(); action(); },
      }, t(label)),
  });

  menuItems.push(
    row(1, "editSequence", () => openSequenceForm({
      title: t("editSequence"),
      sequence: engine.sequence,
      actions: [
        { label: t("saveAsTemplate"), onSelect: (sequence) => { engine.edit(sequence); templates.save(sequence); } },
        { label: t("apply"), primary: true, onSelect: (sequence) => engine.edit(sequence) },
      ],
    })),
    row(2, "startOver", async () => {
      if (!engine.isActive || (await confirmDialog(t("confirmStartOver"), t("startOver")))) engine.restart();
    }),
    row(3, "clear", async () => {
      if (await confirmDialog(t("confirmClear"), t("clear"))) engine.load({});
    }, "button-danger"),
  );
}
