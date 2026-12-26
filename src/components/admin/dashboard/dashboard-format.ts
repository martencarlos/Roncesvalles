const integerFormatter = new Intl.NumberFormat("es-ES");
const decimalFormatter = new Intl.NumberFormat("es-ES", {
  maximumFractionDigits: 1,
});
const updatedFormatter = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const weekdayFormatter = new Intl.DateTimeFormat("es-ES", { weekday: "short" });
const monthFormatter = new Intl.DateTimeFormat("es-ES", { month: "long" });
const MONTH_KEYS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

export function formatNumber(value: number): string {
  return integerFormatter.format(value);
}

export function formatDecimal(value: number): string {
  return decimalFormatter.format(value);
}

export function formatPercentage(value: number): string {
  return `${decimalFormatter.format(value)} %`;
}

export function formatUpdatedTime(iso: string): string {
  return updatedFormatter.format(new Date(iso));
}

/** Parse a community day key as a local calendar date, never as UTC. */
export function dayKeyToDate(dayKey: string): Date {
  const [year, month, day] = dayKey.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function formatDayNumber(dayKey: string): string {
  return String(dayKeyToDate(dayKey).getDate());
}

export function formatWeekdayShort(dayKey: string): string {
  return weekdayFormatter
    .format(dayKeyToDate(dayKey))
    .replace(".", "")
    .toUpperCase();
}

export function formatShortMonth(dayKey: string): string {
  const month = Number(dayKey.split("-")[1]);
  return (MONTH_KEYS[month - 1] ?? "").toUpperCase();
}

export function formatLongMonth(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number);
  const label = `${monthFormatter.format(new Date(year, month - 1, 1))} de ${year}`;
  return label.charAt(0).toUpperCase() + label.slice(1);
}
