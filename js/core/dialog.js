import { h, icon } from "./dom.js";
import { t } from "./i18n.js";

// The common look of windows and panels: heading with X, body and footer.
export const frame = ({ title, body, footer, onDismiss }) =>
  h("div", { class: "frame" },
    title && h("header", { class: "dialog-header" },
      h("h2", {}, title),
      h("button", { class: "icon-button", type: "button", "aria-label": t("close"), onclick: onDismiss }, icon("close"))),
    h("div", { class: "dialog-body" }, body),
    footer && h("footer", { class: "dialog-footer" }, footer));

// Opens a modal window; without a title it has no heading. Returns { el, close, dismiss }. `guard` may resolve to false to
// keep it open when the user presses X or Escape.
export function openDialog({ title, label = title, body, footer, className = "", guard, onClose }) {
  const el = h("dialog", { class: `dialog ${className}`, "aria-label": label });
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

  el.append(frame({ title, body, footer, onDismiss: dismiss }));

  el.addEventListener("cancel", (event) => {
    if (!guard) return;
    event.preventDefault();
    dismiss();
  });
  el.addEventListener("close", close); // closed with Escape
  document.body.append(el);
  el.showModal();
  return { el, close, dismiss };
}

// A small question: just the message and its two buttons.
export function confirmDialog(message, actionLabel, { title, cancelLabel = t("cancel") } = {}) {
  return new Promise((resolve) => {
    let answer = false;
    const dialog = openDialog({
      label: title ?? t("confirmTitle"),
      className: "dialog-small",
      onClose: () => resolve(answer),
      body: [title && h("h2", {}, title), h("p", {}, message)],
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
