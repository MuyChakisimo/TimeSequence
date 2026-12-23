// Keeps the screen on while the timer runs.
export function setupWakeLock({ bus, engine }) {
  if (!("wakeLock" in navigator)) return;
  let lock = null;
  let pending = false;

  const isWanted = () => engine.run.status === "running" && !document.hidden;

  const sync = async () => {
    if (pending) return;
    if (!isWanted()) {
      lock?.release();
      lock = null;
      return;
    }
    if (lock) return;

    pending = true;
    try {
      const granted = await navigator.wakeLock.request("screen");
      granted.addEventListener("release", () => {
        if (lock === granted) lock = null;
      });
      lock = granted;
    } catch {
      // e.g. battery saver; the timer itself is unaffected
    }
    pending = false;
    if (lock && !isWanted()) sync(); // paused while the request was on its way
  };

  bus.on("change", sync);
  document.addEventListener("visibilitychange", sync);
}
