// The list of features. To remove one, delete its line (and its file).
// To add one, create a file that exports a setup function and list it here.
import { setupMenu } from "./menu.js";
import { setupPresets } from "./presets.js";
import { setupPresetEditor } from "./preset_editor.js";
import { setupProgramImport } from "./program_import.js";
import { setupReports } from "./reports.js";
import { setupLanguage } from "./language.js";
import { setupControls } from "./controls.js";
import { setupAdjustTime } from "./adjust_time.js";
import { setupSequenceStrip } from "./sequence_strip.js";
import { setupTimerDisplay } from "./timer_display.js";
import { setupClock } from "./clock.js";
import { setupProgressBar } from "./progress_bar.js";
import { setupUrgency } from "./urgency.js";
import { setupWakeLock } from "./wake_lock.js";
import { setupUpdates } from "./updates.js";

export const features = [
  setupMenu,
  setupPresets,
  setupPresetEditor,
  setupProgramImport,
  setupReports,
  setupLanguage,
  setupControls,
  setupAdjustTime,
  setupSequenceStrip,
  setupTimerDisplay,
  setupClock,
  setupProgressBar,
  setupUrgency,
  setupWakeLock,
  setupUpdates,
];
