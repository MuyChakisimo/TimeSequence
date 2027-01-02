// When you change any file: raise VERSION here and in js/version.js.
// When you add or remove a file: update FILES (tests check both).
const VERSION = "3.12.1";
const PREFIX = "timesequence-app-";
const CACHE = PREFIX + VERSION;

const FILES = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-256.png",
  "./icons/icon-512.png",
  "./js/app.js",
  "./js/core/centering.js",
  "./js/core/dialog.js",
  "./js/core/dom.js",
  "./js/core/drag_sort.js",
  "./js/core/event_bus.js",
  "./js/core/i18n.js",
  "./js/core/id.js",
  "./js/core/native_feel.js",
  "./js/core/scroll_text.js",
  "./js/core/storage.js",
  "./js/core/strings/en.js",
  "./js/core/strings/es.js",
  "./js/core/ticker.js",
  "./js/core/time.js",
  "./js/core/time_field.js",
  "./js/data/meeting.js",
  "./js/data/migrate.js",
  "./js/data/preset_store.js",
  "./js/data/report.js",
  "./js/data/report_store.js",
  "./js/engine/level.js",
  "./js/engine/planner.js",
  "./js/engine/reorder.js",
  "./js/engine/sequence.js",
  "./js/engine/timer_engine.js",
  "./js/export/pdf_writer.js",
  "./js/export/report_pdf.js",
  "./js/features/adjust_time.js",
  "./js/features/clock.js",
  "./js/features/controls.js",
  "./js/features/index.js",
  "./js/features/language.js",
  "./js/features/menu.js",
  "./js/features/preset_editor.js",
  "./js/features/presets.js",
  "./js/features/program_import.js",
  "./js/features/progress_bar.js",
  "./js/features/reports.js",
  "./js/features/sequence_strip.js",
  "./js/features/timer_display.js",
  "./js/features/updates.js",
  "./js/features/urgency.js",
  "./js/features/wake_lock.js",
  "./js/import/pdf_text.js",
  "./js/import/program_parser.js",
  "./js/version.js",
  "./styles/base.css",
  "./styles/features/adjust.css",
  "./styles/features/clock.css",
  "./styles/features/controls.css",
  "./styles/features/dialogs.css",
  "./styles/features/editor.css",
  "./styles/features/forms.css",
  "./styles/features/import.css",
  "./styles/features/menu.css",
  "./styles/features/sequence.css",
  "./styles/features/timer.css",
  "./styles/features/urgency.css",
  "./styles/layout.css",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES.map((url) => new Request(url, { cache: "reload" })));
    // Version 1 has no way to switch to a waiting update, so replace it now.
    const hadVersion1 = (await caches.keys()).some((key) => key.startsWith("timesequence-v"));
    if (hadVersion1) await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    // Only our own caches: other apps can share this web address.
    const old = (await caches.keys()).filter((key) => key.startsWith("timesequence-") && key !== CACHE);
    await Promise.all(old.map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data === "activate") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request.mode === "navigate" ? "./index.html" : request, { ignoreSearch: true });
    return cached || fetch(request);
  })());
});
