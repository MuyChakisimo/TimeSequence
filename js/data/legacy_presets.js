// Carries over presets saved by version 1. The old data is left untouched.
export function readLegacyPresets() {
  try {
    const presets = JSON.parse(localStorage.getItem("time-sequence-presets")) || [];
    return presets.map((preset, index) => ({
      name: preset.name || `Preset ${index + 1}`,
      parts: (preset.timers || []).map((timer) => ({ title: timer.label, seconds: timer.duration })),
    }));
  } catch {
    return [];
  }
}
