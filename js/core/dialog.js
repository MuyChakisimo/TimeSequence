import { h, icon } from "./dom.js";
import { t } from "./i18n.js";

// Opens a modal window. Returns { el, close }. `guard` may resolve to false to
// keep it open when the user presses X or Escape.
export function openDialog({ title, body, footer, className = "", guard, onClose }) {
  const el = h("dialog", { class: `dialog ${className}`, "aria-label": title });
  let closed = false;
  // Runs at once: browsers delay the "close" event while the page is hidden.
  const close = () => {
    if (closed) return;
    closed = true;
    el.close();
    el.remove();
    onClose?.();
  };
  const dismiss = async () => {
    if (!guard || (await guard())) close();
  };

  el.append(
    h("header", { class: "dialog-header" },
      h("h2", {}, title),
      h("button", { class: "icon-button", type: "button", "aria-label": t("close"), onclick: dismiss }, icon("close")),
    ),
    h("div", { class: "dialog-body" }, body),
  );
  if (footer) el.append(h("footer", { class: "dialog-footer" }, footer));

  el.addEventListener("cancel", (event) => {
    if (!guard) return;
    event.preventDefault();
    dismiss();
  });
  el.addEventListener("close", close); // closed with Escape
  document.body.append(el);
  el.showModal();
  return { el, close };
}

export function confirmDialog(message, actionLabel, { title = t("confirmTitle"), cancelLabel = t("cancel") } = {}) {
  return new Promise((resolve) => {
    let answer = false;
    const dialog = openDialog({
      title,
      className: "dialog-small",
      onClose: () => resolve(answer),
      body: h("p", {}, message),
      footer: [
        h("button", { class: "button", type: "button", onclick: () => dialog.close() }, cancelLabel),
        h("button", {
          class: "button button-primary",
          type: "button",
          onclick: () => { answer = true; dialog.close(); },
        }, actionLabel),
      ],
    });
  });
}
