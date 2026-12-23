// The list of features. To remove one, delete its line (and its file).
// To add one, create a file that exports a setup function and list it here.
import { setupMenu } from "./menu.js";
import { setupControls } from "./controls.js";
import { setupAddTimer } from "./add_timer.js";
import { setupSequenceStrip } from "./sequence_strip.js";
import { setupPartEditor } from "./part_editor.js";
import { setupTimerDisplay } from "./timer_display.js";
import { setupClock } from "./clock.js";
import { setupProgressBar } from "./progress_bar.js";
import { setupUrgency } from "./urgency.js";
import { setupTemplates } from "./templates.js";
import { setupSequenceEditor } from "./sequence_editor.js";
import { setupPdfImport } from "./pdf_import.js";
import { setupOptions } from "./options.js";
import { setupWakeLock } from "./wake_lock.js";
import { setupUpdates } from "./updates.js";

export const features = [
  setupMenu,
  setupControls,
  setupAddTimer,
  setupSequenceStrip,
  setupPartEditor,
  setupTimerDisplay,
  setupClock,
  setupProgressBar,
  setupUrgency,
  setupTemplates,
  setupSequenceEditor,
  setupPdfImport,
  setupOptions,
  setupWakeLock,
  setupUpdates,
];
