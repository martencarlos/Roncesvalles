export const CANONICAL_BOOKING_STATUSES = Object.freeze([
  'pending',
  'completed',
  'cancelled',
]);

/**
 * Retired booking states and the canonical state they represent.
 * "confirmed" was used by the old confirmation workflow until that feature was
 * removed on 2026-02-24. Confirmed bookings are past bookings that were
 * attended, so they map to "completed".
 */
const LEGACY_BOOKING_STATUS_MAP = Object.freeze({
  confirmed: 'completed',
});

/**
 * Normalize one legacy booking document/row into the current booking shape.
 *
 * - status "confirmed" -> "completed"
 * - a confirmed booking's finalAttendees becomes numberOfPeople (the old
 *   confirmation flow treated finalAttendees as the authoritative head count)
 * - when the head count changes, the previous estimate is kept in
 *   legacyData.originalNumberOfPeople for provenance
 *
 * Rows that are already in a canonical state are never rewritten, so later
 * edits to numberOfPeople on a completed booking are preserved.
 */
export function normalizeLegacyBooking({ status, numberOfPeople, legacyData }) {
  const mappedStatus = LEGACY_BOOKING_STATUS_MAP[status];
  if (!mappedStatus) {
    return {
      status,
      numberOfPeople,
      legacyData,
      statusChanged: false,
      attendeesChanged: false,
    };
  }

  const finalAttendees = legacyData?.finalAttendees;
  const hasValidFinalAttendees =
    Number.isInteger(finalAttendees) && finalAttendees >= 1;
  const normalizedNumberOfPeople = hasValidFinalAttendees
    ? finalAttendees
    : numberOfPeople;
  const attendeesChanged = normalizedNumberOfPeople !== numberOfPeople;
  const normalizedLegacyData =
    attendeesChanged && legacyData && typeof legacyData === 'object' && !Array.isArray(legacyData)
      ? { ...legacyData, originalNumberOfPeople: numberOfPeople }
      : legacyData;

  return {
    status: mappedStatus,
    numberOfPeople: normalizedNumberOfPeople,
    legacyData: normalizedLegacyData,
    statusChanged: true,
    attendeesChanged,
  };
}
