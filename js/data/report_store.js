const KEY = "reports";
const LIMIT = 30;

// The last meetings, newest first. Emits "reports:changed" after every change.
export class ReportStore {
  constructor({ bus, storage }) {
    this.bus = bus;
    this.storage = storage;
    this.items = storage.load(KEY, []);
  }

  all() {
    return this.items;
  }

  // A meeting that was resumed and ended again replaces its first report.
  save(report) {
    this.items = [report, ...this.items.filter((item) => item.id !== report.id)].slice(0, LIMIT);
    this.#changed();
  }

  remove(id) {
    this.items = this.items.filter((item) => item.id !== id);
    this.#changed();
  }

  #changed() {
    this.storage.save(KEY, this.items);
    this.bus.emit("reports:changed");
  }
}
