import { getCommunityDayKey } from "@/lib/booking-policy";
import type { ActivityLogEntry } from "@/lib/activity-types";

const timeFormatter = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const updatedFormatter = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const dayFormatter = new Intl.DateTimeFormat("es-ES", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const fullDateFormatter = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  dateStyle: "long",
  timeStyle: "short",
});

export interface ActivityDayGroup {
  dayKey: string;
  events: ActivityLogEntry[];
}

export function addActivityDays(dayKey: string, amount: number): string {
  const [year, month, day] = dayKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + amount))
    .toISOString()
    .slice(0, 10);
}

export function isValidDayKey(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function formatActivityClock(timestamp: string): string {
  return timeFormatter.format(new Date(timestamp));
}

export function formatActivityUpdated(iso: string): string {
  return updatedFormatter.format(new Date(iso));
}

export function formatActivityFullDate(timestamp: string): string {
  return fullDateFormatter.format(new Date(timestamp));
}

export function formatActivityDayLabel(dayKey: string, todayKey: string): string {
  const date = new Date(`${dayKey}T12:00:00.000Z`);
  const long = dayFormatter.format(date);
  const capitalised = long.charAt(0).toUpperCase() + long.slice(1);
  if (dayKey === todayKey) return `Hoy · ${capitalised}`;
  if (dayKey === addActivityDays(todayKey, -1)) return `Ayer · ${capitalised}`;
  return capitalised;
}

export function formatDayKeyShort(dayKey: string): string {
  const [year, month, day] = dayKey.split("-");
  return `${day}/${month}/${year}`;
}

export function groupActivityByDay(
  logs: ActivityLogEntry[]
): ActivityDayGroup[] {
  const groups = new Map<string, ActivityLogEntry[]>();
  for (const log of logs) {
    const dayKey = getCommunityDayKey(new Date(log.timestamp));
    const events = groups.get(dayKey);
    if (events) events.push(log);
    else groups.set(dayKey, [log]);
  }
  return Array.from(groups, ([dayKey, events]) => ({ dayKey, events }));
}
