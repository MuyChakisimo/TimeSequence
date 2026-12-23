import { h } from "../core/dom.js";
import { confirmDialog } from "../core/dialog.js";
import { t } from "../core/i18n.js";
import { formatDuration } from "../core/time.js";
import { buildPlan } from "../engine/planner.js";
import { openSequenceForm } from "./sequence_form.js";

export function setupTemplates({ bus, engine, templates, menuItems }) {
  const load = async (sequence) => {
    if (engine.isActive && !(await confirmDialog(t("replaceActive"), t("load")))) return false;
    engine.load(sequence);
    return true;
  };

  // Imports and the sequence editor open the same form through this event.
  const edit = (template, title = t("editTemplate")) =>
    openSequenceForm({
      title,
      sequence: template,
      actions: [
        { label: t("save"), onSelect: (sequence) => templates.save({ id: template.id, ...sequence }) },
        { label: `${t("save")} + ${t("load").toLowerCase()}`, primary: true, onSelect: (sequence) => {
          load(templates.save({ id: template.id, ...sequence }));
        } },
      ],
    });
  bus.on("template:edit", edit);

  menuItems.push({
    group: "templates",
    order: 1,
    render(closeMenu) {
      const list = h("ul", { class: "template-list" });
      const draw = () => list.replaceChildren(...templates.all().map((template) => {
        const plan = buildPlan(template);
        return h("li", {},
          h("div", { class: "template-info" },
            h("strong", {}, template.name || t("untitled")),
            h("span", {}, `${plan.overBy ? "⚠️ " : ""}${formatDuration(plan.total)}`)),
          h("div", { class: "template-actions" },
            h("button", { class: "button button-primary", type: "button", onclick: async () => { if (await load(template)) closeMenu(); } }, t("load")),
            h("button", { class: "button", type: "button", onclick: () => { closeMenu(); edit(template); } }, t("edit")),
            h("button", { class: "button button-danger", type: "button", onclick: async () => {
              if (!(await confirmDialog(t("deleteTemplate", { name: template.name }), t("delete")))) return;
              templates.remove(template.id);
              draw();
            } }, t("delete"))));
      }));
      draw();
      return list;
    },
  }, {
    group: "templates",
    order: 2,
    render: (closeMenu) =>
      h("button", { class: "button button-wide", type: "button", onclick: () => { closeMenu(); edit({}, t("newTemplate")); } }, t("newTemplate")),
  });
}
