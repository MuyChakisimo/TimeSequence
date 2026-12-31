import { h, iconButton } from "../core/dom.js";
import { confirmDialog } from "../core/dialog.js";
import { t } from "../core/i18n.js";
import { scrollText } from "../core/scroll_text.js";
import { formatTotal } from "../core/time.js";
import { buildPlan } from "../engine/planner.js";
import { menuSection } from "./menu.js";

// The list of saved sequences in the menu. Ten fit; the rest scroll.
export function setupPresets({ bus, engine, presets, panel, menuSections }) {
  const load = async (preset, closeMenu) => {
    if (engine.isActive && !(await confirmDialog(t("replaceActive"), t("load")))) return;
    engine.load({ ...preset, sourceId: preset.id });
    closeMenu();
  };

  const row = (preset, index, closeMenu) => {
    const plan = buildPlan(preset);
    const name = preset.name || t("untitled");
    const button = (iconName, label, onclick, disabled = false) => iconButton(iconName, label, onclick, { "aria-label": `${label}: ${name}`, disabled });
    return h("li", { class: `preset-row ${engine.sequence.sourceId === preset.id ? "is-loaded" : ""}` },
      h("span", { class: "preset-number" }, String(index + 1)),
      scrollText("preset-name", name),
      h("span", { class: `preset-time ${plan.overBy ? "is-over" : ""}` },
        plan.overBy ? "⚠️ " : "", formatTotal(preset.limitSec || plan.total)),
      button("load", t("load"), () => load(preset, closeMenu)),
      button("pencil", t("edit"), () => bus.emit("preset:edit", preset), engine.isLocked && engine.sequence.sourceId === preset.id));
  };

  // While choosing which ones to delete, the whole row is a checkbox
  const choiceRow = (preset, chosen, onchange) => h("li", { class: "preset-row" },
    h("label", { class: "preset-choice" },
      h("input", { type: "checkbox", checked: chosen.has(preset.id), onchange: (event) => {
        chosen[event.target.checked ? "add" : "delete"](preset.id);
        onchange();
      } }),
      h("span", { class: "preset-name" }, preset.name || t("untitled")),
      h("span", { class: "preset-time" }, formatTotal(preset.limitSec || buildPlan(preset).total))));

  let redraw = null; // only while the menu is open
  bus.on("presets:changed", () => redraw?.());

  menuSections.push({
    order: 1,
    onClose: () => (redraw = null),
    render(closeMenu) {
      const list = h("ol", { class: "preset-list" });
      const empty = h("p", { class: "hint" }, t("noPresets"));
      let chosen = null; // ids to delete, while choosing
      const all = h("input", { type: "checkbox", onchange: () => {
        chosen = new Set(all.checked ? presets.all().map((preset) => preset.id) : []);
        redraw();
      } });
      const remove = h("button", { class: "button button-danger", type: "button", onclick: async () => {
        const ids = [...chosen];
        const question = ids.length === 1
          ? t("confirmDelete", { name: presets.get(ids[0])?.name || t("untitled") })
          : t("confirmDeleteMany", { count: ids.length });
        if (!(await confirmDialog(question, t("delete")))) return;
        chosen = null;
        presets.remove(...ids);
        if (ids.includes(engine.sequence.sourceId)) engine.edit({ sourceId: "" });
      } });
      const bar = h("div", { class: "preset-choosing" },
        h("label", { class: "check" }, all, t("selectAll")),
        h("button", { class: "button", type: "button", onclick: () => choose(null) }, t("cancel")),
        remove);
      const select = iconButton("trash", t("deleteSeveral"), async () => {
        if (chosen) choose(null);
        else if (await panel.dismiss()) choose(new Set()); // one of them could be open in the editor
      });
      const add = iconButton("plus", t("newSequence"), () => bus.emit("preset:edit", null));
      const choose = (ids) => {
        chosen = ids;
        redraw();
      };
      const showCount = () => {
        remove.textContent = `${t("delete")} (${chosen.size})`;
        remove.disabled = !chosen.size;
        all.checked = chosen.size === presets.all().length;
      };
      redraw = () => {
        const items = presets.all();
        const scroll = list.scrollTop;
        list.replaceChildren(...items.map((preset, i) => (chosen ? choiceRow(preset, chosen, showCount) : row(preset, i, closeMenu))));
        list.scrollTop = scroll;
        empty.hidden = items.length > 0;
        select.hidden = !items.length;
        select.setAttribute("aria-pressed", String(Boolean(chosen)));
        add.hidden = Boolean(chosen);
        bar.hidden = !chosen;
        if (chosen) showCount();
      };
      redraw();
      return menuSection(t("presets"), { action: h("div", { class: "menu-actions" }, select, add), children: [bar, list, empty] });
    },
  });
}
