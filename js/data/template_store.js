import { createId } from "../core/id.js";
import { createSequence } from "../engine/sequence.js";
import { createMeetingTemplate } from "./default_template.js";
import { readLegacyPresets } from "./legacy_presets.js";

const KEY = "templates";
const normalize = (template) => ({ id: template.id || createId(), ...createSequence(template) });

export class TemplateStore {
  constructor(storage) {
    this.storage = storage;
    const saved = storage.load(KEY);
    this.items = (saved || [createMeetingTemplate(), ...readLegacyPresets()]).map(normalize);
    if (!saved) this.#persist();
  }

  all() {
    return this.items;
  }

  get(id) {
    return this.items.find((item) => item.id === id) || null;
  }

  save(template) {
    const item = normalize(template);
    const index = this.items.findIndex((existing) => existing.id === item.id);
    if (index < 0) this.items.push(item);
    else this.items[index] = item;
    this.#persist();
    return item;
  }

  remove(id) {
    this.items = this.items.filter((item) => item.id !== id);
    this.#persist();
  }

  #persist() {
    this.storage.save(KEY, this.items);
  }
}
