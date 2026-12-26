const dateFormatter = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/**
 * Audit details store calendar dates as text. Format the underlying instant in
 * the community timezone so a midnight booking never shows the previous day.
 */
export function formatActivityDate(date: Date | string): string {
  return dateFormatter.format(new Date(date));
}
