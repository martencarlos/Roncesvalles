// Booking permissions and calendar-day rules shared by the API and the UI.

export type StaffRole = "admin" | "it_admin" | "conserje";

/**
 * Staff roles can book on behalf of any apartment, including past dates.
 * Residents (`role: "user"`) can only book for their own apartment from today on.
 */
export function isStaffRole(role: string | null | undefined): role is StaffRole {
  return role === "admin" || role === "it_admin" || role === "conserje";
}

const COMMUNITY_TIME_ZONE = "Europe/Madrid";

const calendarDayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: COMMUNITY_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Returns the calendar day (YYYY-MM-DD) of an instant in the community's
 * timezone. The server runs in UTC, so comparing raw server-local midnights
 * would reject a resident's booking for "today" during part of the day.
 */
export function getCommunityDayKey(date: Date): string {
  const parts = calendarDayFormatter.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";

  return `${part("year")}-${part("month")}-${part("day")}`;
}

/**
 * True when the booking's calendar day is before today's calendar day in the
 * community (Europe/Madrid). Times later today are not considered past.
 */
export function isBookingDayInPast(date: Date, now: Date = new Date()): boolean {
  return getCommunityDayKey(date) < getCommunityDayKey(now);
}
