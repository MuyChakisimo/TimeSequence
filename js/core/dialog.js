import { h, icon } from "./dom.js";
import { t } from "./i18n.js";

// Opens a modal window. Returns { el, close }.
export function openDialog({ title, body, footer, className = "" }) {
  const el = h("dialog", { class: `dialog ${className}`, "aria-label": title });
  const close = () => el.close();

  el.append(
    h("header", { class: "dialog-header" },
      h("h2", {}, title),
      h("button", { class: "icon-button", type: "button", "aria-label": t("close"), onclick: close }, icon("close")),
    ),
    h("div", { class: "dialog-body" }, body),
  );
  if (footer) el.append(h("footer", { class: "dialog-footer" }, footer));

  el.addEventListener("close", () => el.remove());
  document.body.append(el);
  el.showModal();
  return { el, close };
}

export function confirmDialog(message, actionLabel) {
  return new Promise((resolve) => {
    let answer = false;
    const dialog = openDialog({
      title: t("confirmTitle"),
      className: "dialog-small",
      body: h("p", {}, message),
      footer: [
        h("button", { class: "button", type: "button", onclick: () => dialog.close() }, t("cancel")),
        h("button", {
          class: "button button-primary",
          type: "button",
          onclick: () => { answer = true; dialog.close(); },
        }, actionLabel),
      ],
    });
    dialog.el.addEventListener("close", () => resolve(answer));
  });
}
