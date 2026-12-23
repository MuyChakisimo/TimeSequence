import { h } from "../core/dom.js";
import { t } from "../core/i18n.js";
import { VERSION } from "../version.js";

const CHECK_EVERY_MS = 30 * 60 * 1000;
const RETRY_MS = 15 * 1000;

// Offline support and automatic updates.
// Looks for a new version on opening, on returning to the app, and every half
// hour. It installs by itself, but never while a timer is running or paused,
// or while a window is open.
export function setupUpdates({ bus, engine, menuItems }) {
  menuItems.push({
    group: "app",
    order: 1,
    render: () => h("p", { class: "hint" }, t("version", { version: VERSION })),
  });

  if (!("serviceWorker" in navigator)) return;
  let registration = null;
  let applying = false;

  const applyIfFree = () => {
    if (!registration?.waiting || applying) return;
    if (engine.isActive || document.querySelector("dialog[open]")) return;
    applying = true;
    registration.waiting.postMessage("activate");
  };

  const check = () => {
    if (document.visibilityState !== "visible") return;
    registration?.update().catch(() => {}); // offline: try again later
    applyIfFree();
  };

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (applying) location.reload(); // the sequence is saved, so nothing is lost
  });

  navigator.serviceWorker.register("./service-worker.js").then((result) => {
    registration = result;
    applyIfFree();
    document.addEventListener("visibilitychange", check);
    bus.on("change", applyIfFree);
    setInterval(check, CHECK_EVERY_MS);
    setInterval(applyIfFree, RETRY_MS);
  }).catch((error) => console.error("Service worker failed", error));
}
