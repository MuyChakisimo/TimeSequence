// Makes the page behave like an installed app. The rest is in styles/base.css
// (touch-action, overscroll) and the viewport tag; iPhones ignore that tag, and
// announce a pinch with this event instead.
export function lockZoom() {
  document.addEventListener("gesturestart", (event) => event.preventDefault());
}
