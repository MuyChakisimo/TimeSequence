// Keeps the screen on while the timer runs.
export function setupWakeLock({ bus, engine }) {
  if (!("wakeLock" in navigator)) return;
  let lock = null;
  let pending = false;

  const sync = async () => {
    const wanted = engine.run.status === "running" && document.visibilityState === "visible";
    if (!wanted) {
      lock?.release();
      lock = null;
    } else if (!lock && !pending) {
      pending = true;
      try {
        lock = await navigator.wakeLock.request("screen");
        lock.addEventListener("release", () => (lock = null));
      } catch {
        lock = null; // e.g. battery saver; the timer itself is unaffected
      }
      pending = false;
    }
  };

  bus.on("change", sync);
  document.addEventListener("visibilitychange", sync);
}
