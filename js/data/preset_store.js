import { createId } from "../core/id.js";
import { createSequence } from "../engine/sequence.js";
import { createMeetingPreset } from "./meeting.js";
import { makeTransitionsAuto, readLegacyPresets, upgradeSequence } from "./migrate.js";

const KEY = "templates";
const normalize = (preset) => ({ ...createSequence(preset), id: preset.id || createId(), sourceId: "" });

// Saved sequences. Emits "presets:changed" after every change.
export class PresetStore {
  constructor({ bus, storage }) {
    this.bus = bus;
    this.storage = storage;
    let saved = storage.load(KEY)?.map((item) => upgradeSequence(item, storage.load("continueAtEnd", false)));
    if (!storage.load("autoTransitions", false)) saved = saved?.map(makeTransitionsAuto);
    this.items = (saved ?? [createMeetingPreset(), ...readLegacyPresets()]).map(normalize);
    this.storage.save(KEY, this.items);
    this.storage.save("autoTransitions", true);
  }

  all() {
    return this.items;
  }

  get(id) {
    return this.items.find((item) => item.id === id) ?? null;
  }

  // Replaces the preset with the same id, or adds a new one at the end.
  save(preset) {
    const item = normalize(preset);
    const index = this.items.findIndex((existing) => existing.id === item.id);
    if (index < 0) this.items.push(item);
    else this.items[index] = item;
    this.#changed();
    return item;
  }

  remove(id) {
    this.items = this.items.filter((item) => item.id !== id);
    this.#changed();
  }

  #changed() {
    this.storage.save(KEY, this.items);
    this.bus.emit("presets:changed");
  }
}
