import { confirmDialog } from "../core/dialog.js";
import { t } from "../core/i18n.js";

// Offline support and updates.
//
// A new version downloads quietly in the background, but the app never
// switches on its own while open. When one is found on opening or coming back,
// it asks as soon as no window is open and no timer is active. "Later" installs
// it when the app is closed; if it stays in the background, it asks again.
const JUST_OPENED_MS = 60 * 1000;
const ASK_AGAIN_MS = 12 * 60 * 60 * 1000;

export function setupUpdates({ bus, engine }) {
  if (!("serviceWorker" in navigator)) return;
  let registration = null;
  let openedAt = Date.now();
  let askedAt = 0;
  let accepted = false;
  let due = false; // found, but something was in the way

  const ask = async () => {
    const now = Date.now();
    // No controller: this is the first visit, so there is nothing to update
    if (!registration.waiting || !navigator.serviceWorker.controller || accepted) return;
    if (now - askedAt < ASK_AGAIN_MS || (!due && now - openedAt > JUST_OPENED_MS)) return;
    due = true;
    if (engine.isActive || document.querySelector("dialog[open]")) return;
    askedAt = now;
    due = false;
    accepted = await confirmDialog(t("updateReady"), t("updateNow"), { title: t("updateTitle"), cancelLabel: t("updateLater") });
    if (accepted) registration.waiting?.postMessage("activate");
  };

  const watch = (worker) => worker?.addEventListener("statechange", () => {
    if (worker.state === "installed") ask();
  });

  bus.on("tick", () => due && ask());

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
    registration.update().catch(() => {});
    ask();
  }).catch((error) => console.error("Service worker failed", error));
}
