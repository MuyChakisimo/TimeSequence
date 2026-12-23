// The app's only repeating timer. It beats once a second, right when the
// countdown reaches a new second, and rests while the app is not visible:
// the engine works from timestamps, so it catches up on return.
export function startTicker({ bus, engine }) {
  let timer = null;

  const schedule = () => {
    clearTimeout(timer);
    if (!document.hidden) timer = setTimeout(beat, engine.msToNextSecond());
  };
  const beat = () => {
    if (!document.hidden) engine.tick();
    schedule();
  };

  bus.on("change", schedule); // play, pause or +/- can move the second
  document.addEventListener("visibilitychange", beat);
  schedule();
}
