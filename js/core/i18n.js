import { storage } from "./storage.js";
import es from "./strings/es.js";
import en from "./strings/en.js";

const LANGUAGES = { es, en };
const saved = storage.load("language");
export const language = saved in LANGUAGES ? saved : "es";

// t("confirmDelete", { name: "Canción" }) fills {name} in the text
export function t(key, values = {}) {
  const text = LANGUAGES[language][key] ?? en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name) => values[name] ?? "");
}

export function setLanguage(code) {
  storage.save("language", code);
  location.reload(); // a running timer picks up where it should be
}
