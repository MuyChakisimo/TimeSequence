import { h, iconButton } from "../core/dom.js";
import { confirmDialog } from "../core/dialog.js";
import { t } from "../core/i18n.js";
import { scrollText } from "../core/scroll_text.js";
import { formatTotal } from "../core/time.js";
import { buildPlan } from "../engine/planner.js";
import { menuSection } from "./menu.js";

// The list of saved sequences in the menu. Ten fit; the rest scroll.
export function setupPresets({ bus, engine, presets, menuSections }) {
  const load = async (preset, closeMenu) => {
    if (engine.isActive && !(await confirmDialog(t("replaceActive"), t("load")))) return;
    engine.load({ ...preset, sourceId: preset.id });
    closeMenu();
  };

  const row = (preset, index, closeMenu) => {
    const plan = buildPlan(preset);
    const name = preset.name || t("untitled");
    const button = (iconName, label, onclick) => iconButton(iconName, label, onclick, { "aria-label": `${label}: ${name}` });
    return h("li", { class: `preset-row ${engine.sequence.sourceId === preset.id ? "is-loaded" : ""}` },
      h("span", { class: "preset-number" }, String(index + 1)),
      scrollText("preset-name", name),
      h("span", { class: `preset-time ${plan.overBy ? "is-over" : ""}` },
        plan.overBy ? "⚠️ " : "", formatTotal(preset.limitSec || plan.total)),
      button("load", t("load"), () => load(preset, closeMenu)),
      button("pencil", t("edit"), () => bus.emit("preset:edit", preset)));
  };

  let redraw = null; // only while the menu is open
  bus.on("presets:changed", () => redraw?.());

  menuSections.push({
    order: 1,
    onClose: () => (redraw = null),
    render(closeMenu) {
      const list = h("ol", { class: "preset-list" });
      const empty = h("p", { class: "hint" }, t("noPresets"));
      redraw = () => {
        list.replaceChildren(...presets.all().map((preset, i) => row(preset, i, closeMenu)));
        empty.hidden = presets.all().length > 0;
      };
      redraw();
      const add = iconButton("plus", t("newSequence"), () => bus.emit("preset:edit", null));
      return menuSection(t("presets"), { action: add, children: [list, empty] });
    },
  });
}
