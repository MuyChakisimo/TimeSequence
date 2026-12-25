import { centerDigits } from "./core/centering.js";
import { EventBus } from "./core/event_bus.js";
import { language } from "./core/i18n.js";
import { lockZoom } from "./core/native_feel.js";
import { storage } from "./core/storage.js";
import { startTicker } from "./core/ticker.js";
import { TimerEngine } from "./engine/timer_engine.js";
import { PresetStore } from "./data/preset_store.js";
import { upgradeSequence } from "./data/migrate.js";
import { features } from "./features/index.js";

document.documentElement.lang = language;
centerDigits();
lockZoom();

const bus = new EventBus();
const upgrade = (saved) => upgradeSequence(saved, { continueAtEnd: storage.load("continueAtEnd", false) });

// Everything a feature may use. Features talk to each other only through `bus`.
const app = {
  bus,
  storage,
  engine: new TimerEngine({ bus, storage, upgrade }),
  presets: new PresetStore({ bus, storage }),
  menuSections: [], // { order, render(closeMenu), onClose? }
  menuFooter: [], // functions that return something for the bottom of the menu
  panel: null, // the panel beside the menu, set by features/menu.js
};

features.forEach((setup) => setup(app));
app.engine.start();
startTicker(app);
document.documentElement.dataset.ready = "true"; // tells the safety net in index.html all is well
