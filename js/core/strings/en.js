export default {
  // General
  close: "Close", cancel: "Cancel", save: "Save", delete: "Delete", edit: "Edit", load: "Load", move: "Move",
  confirmTitle: "Confirm", untitled: "Untitled", minutes: "Minutes", seconds: "Seconds", hours: "Hours",

  // Main screen
  menu: "Menu", play: "Start", pause: "Pause", next: "Next", prev: "Previous",
  noSequence: "No sequence loaded", chooseSequence: "Choose a sequence",
  transition: "Transition", extraTime: "Extra time", overTime: "Time is up", finished: "Finished",
  nextUp: "Next: {title}", lastPart: "Last part",
  now: "Now", left: "Left", ends: "Ends",
  onTime: "on time", late: "{min} min late", early: "{min} min early",
  simpleTimer: "Timer", adjustTime: "Add or remove time", nothingToAdjust: "There is no time to adjust",
  clear: "Clear", clearSequence: "Clear the sequence from the screen",
  stop: "Stop", confirmStop: "End the sequence?",
  confirmClear: "Stop the timer and clear the sequence?",
  setTo: "Set to", apply: "Apply", timeLeft: "Time left", length: "Length",

  // Menu
  presets: "Preset sequences", newSequence: "New sequence", noPresets: "Tap + to create a sequence.",
  deleteSeveral: "Delete several", selectAll: "Select all", confirmDeleteMany: "Delete {count} sequences? This can't be undone.",
  replaceActive: "Stop the current timer and load this one?",
  language: "App language",
  version: "Version {version}", createdBy: "Created by {name}",

  // Sequence editor
  editSequence: "Edit sequence", sequenceName: "Sequence name", maxTime: "Max time", startTime: "Start time",
  continueAtEnd: "Continue timer after sequence",
  deleteSequence: "Delete sequence", confirmDelete: "Delete “{name}”? This can't be undone.",
  confirmDiscard: "You have unsaved changes.", discard: "Discard",
  sections: "Sections", addSection: "Add section", sectionTitle: "Section title", color: "Color",
  addedTime: "Added timer", autoHint: "Auto: gains or loses time while running so it ends on time.",
  manualHint: "Manual: at 0 it keeps counting (+0:01) until you press Next.",
  upHint: "Count up: starts at 0:00 and goes on until you press Next.",
  manualTransitionHint: "Manual: counts up from 0:00 until you press Next.", lockHint: "Lock: this time does not adjust itself",
  dragHint: "Drag to move",
  totalOf: "{total} of {limit}", overLimit: "Over the max time", autoFill: "Auto-fill",
  needTime: "Enter a time greater than 0.", needSections: "Add at least one section.",
  color_gray: "Gray", color_teal: "Teal", color_gold: "Gold", color_red: "Red",
  color_blue: "Blue", color_green: "Green", color_purple: "Purple", color_pink: "Pink",

  // Import
  importTitle: "Import", importProgram: "Import JW Program", reading: "Reading…",
  importHelp: "Check the weeks you want to keep, and choose whether each one is added or replaces one of your sequences.",
  replaceAll: "Replace all, in order", destination: "Destination",
  addAsNew: "Add as new", replaceOne: "Replace {name}",
  importResult: "New: {added} · Replaced: {replaced}",
  importFailedTitle: "Could not read the PDF",
  importFailed: "Open the PDF, copy the program text, and paste it here.",
  programText: "Program text", readText: "Read text", noPartsFound: "No timed parts found in this text.",

  // Reports
  report: "Report", reports: "Reports", viewReports: "View reports", noReports: "When a sequence ends, its report is saved here.",
  reportReady: "PDF report ready", reportSaved: "It is also saved in Menu > Reports.",
  downloadPdf: "Download PDF", download: "Download", notNow: "Not now",
  reportPart: "Title", reportPlanned: "Assigned", reportUsed: "Used", reportDifference: "Over / under", reportPaused: "Paused",
  transitions: "Transitions", total: "Total",

  // Updates
  updateTitle: "Update available", updateReady: "Install it now, or when you close the app?",
  updateNow: "Update", updateLater: "Later",
};
