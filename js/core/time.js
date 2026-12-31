import { language } from "./i18n.js";

const pad = (value) => String(value).padStart(2, "0");

// 65 -> "1:05", 3700 -> "1:01:40"
export function formatDuration(totalSeconds) {
  const safe = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return hours
    ? `${hours}:${pad(minutes)}:${pad(seconds)}`
    : `${minutes}:${pad(seconds)}`;
}

// 75 -> "+1:15", -120 -> "–2:00"
export const formatSigned = (seconds) => `${seconds > 0 ? "+" : seconds < 0 ? "–" : ""}${formatDuration(Math.abs(seconds))}`;

// Longer totals, as hours and minutes: 6300 -> "1:45 h", 6330 -> "1:45:30 h"
export function formatTotal(totalSeconds) {
  const safe = Math.max(0, Math.round(totalSeconds));
  const seconds = safe % 60;
  return `${Math.floor(safe / 3600)}:${pad(Math.floor((safe % 3600) / 60))}${seconds ? `:${pad(seconds)}` : ""} h`;
}

// 12 or 24 hours follows the device, whatever the app language is
const { hour12 } = new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions();

const clock = new Intl.DateTimeFormat(language, { hour: "numeric", minute: "2-digit", hour12 });

export const formatClock = (timestamp) => clock.format(timestamp);

// "19:30" -> timestamp for that time on the same day as `now`
export function timeOnDay(hhmm, now) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm || "");
  if (!match) return null;
  return new Date(now).setHours(Number(match[1]), Number(match[2]), 0, 0);
}
