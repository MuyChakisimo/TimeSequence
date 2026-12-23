import { confirmDialog } from "../core/dialog.js";
import { t } from "../core/i18n.js";

// Offline support and updates.
//
// A new version downloads quietly in the background, but the app never
// switches on its own while open. It asks only right after opening or coming
// back, and never while a timer is running or paused. "Later" installs it when
// the app is closed; if it stays open in the background, it asks again.
const JUST_OPENED_MS = 60 * 1000;
const ASK_AGAIN_MS = 12 * 60 * 60 * 1000;

export function setupUpdates({ engine }) {
  if (!("serviceWorker" in navigator)) return;
  let registration = null;
  let openedAt = Date.now();
  let askedAt = 0;
  let accepted = false;

  const ask = async () => {
    const now = Date.now();
    // No controller: this is the first visit, so there is nothing to update
    if (!registration.waiting || !navigator.serviceWorker.controller || accepted) return;
    if (now - openedAt > JUST_OPENED_MS || now - askedAt < ASK_AGAIN_MS) return;
    if (engine.isActive || document.querySelector("dialog[open]")) return;
    askedAt = now;
    accepted = await confirmDialog(t("updateReady"), t("updateNow"), { title: t("updateTitle"), cancelLabel: t("updateLater") });
    if (accepted) registration.waiting?.postMessage("activate");
  };

  const watch = (worker) => worker?.addEventListener("statechange", () => {
    if (worker.state === "installed") ask();
  });

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (accepted) location.reload(); // the loaded sequence is saved
  });

  navigator.serviceWorker.register("./service-worker.js").then((result) => {
    registration = result;
    watch(registration.installing);
    registration.addEventListener("updatefound", () => watch(registration.installing));
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") return;
      openedAt = Date.now();
      registration.update().catch(() => {}); // offline: next time
      ask();
    });
    ask();
  }).catch((error) => console.error("Service worker failed", error));
}
