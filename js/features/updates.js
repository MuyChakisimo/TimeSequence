import { h } from "../core/dom.js";
import { t } from "../core/i18n.js";
import { VERSION } from "../version.js";

// Offline support and app updates.
export function setupUpdates({ engine, menuItems }) {
  if (!("serviceWorker" in navigator)) return;
  let applying = false;
  const ready = navigator.serviceWorker.register("./service-worker.js").catch((error) => {
    console.error("Service worker failed", error);
    return null;
  });

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (applying) location.reload();
  });

  // Resolves once a new version is downloaded, or null if there is none.
  const findUpdate = async () => {
    const registration = await ready;
    if (!registration) return null;
    if (!registration.waiting) await registration.update().catch(() => {});
    const worker = registration.installing;
    if (worker) {
      await new Promise((resolve) => worker.addEventListener("statechange", () =>
        ["installed", "redundant"].includes(worker.state) && resolve()));
    }
    return registration.waiting;
  };

  menuItems.push({
    group: "app",
    order: 1,
    render() {
      const note = h("p", { class: "hint", role: "status" }, t("version", { version: VERSION }));
      const button = h("button", { class: "button button-wide", type: "button" }, t("checkUpdate"));

      const offer = (worker) => {
        button.textContent = t("updateNow");
        button.onclick = () => {
          if (engine.isActive) return void (note.textContent = t("updateBlocked"));
          applying = true;
          worker.postMessage("activate");
        };
      };
      button.onclick = async () => {
        button.disabled = true;
        button.textContent = t("checking");
        const worker = await findUpdate();
        button.disabled = false;
        button.textContent = t("checkUpdate");
        if (worker) offer(worker);
        else note.textContent = `${t("version", { version: VERSION })} · ${t("noUpdate")}`;
      };
      ready.then((registration) => registration?.waiting && offer(registration.waiting));
      return h("div", { class: "form" }, button, note);
    },
  });
}
