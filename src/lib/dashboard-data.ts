import type { QueryResultRow } from "pg";
import { getCommunityDayKey } from "./booking-policy";
import { query } from "./postgres";
import {
  activeApartmentsQuery,
  blockedWindowQuery,
  bookingWindowQuery,
  monthlyTrendQuery,
  residentsQuery,
  topApartmentsQuery,
  upcomingBookingsQuery,
  upcomingCountsQuery,
  type DashboardApartmentRow,
  type DashboardBlockRow,
  type DashboardBookingRow,
  type DashboardCountRow,
  type DashboardMonthlyRow,
  type DashboardResidentRow,
  type DashboardTopApartmentRow,
} from "./dashboard-queries";
import { buildDashboardSnapshot } from "./dashboard-model";
import type { DashboardSnapshot } from "./dashboard-types";

export async function getDashboardData(
  now: Date = new Date()
): Promise<DashboardSnapshot> {
  const todayKey = getCommunityDayKey(now);
  const windowQuery = bookingWindowQuery(todayKey);
  const blocksQuery = blockedWindowQuery(todayKey);
  const monthlyQuery = monthlyTrendQuery(now);
  const residentsSql = residentsQuery(now);
  const activeApartmentsSql = activeApartmentsQuery(todayKey);
  const topApartmentsSql = topApartmentsQuery(now);
  const upcomingQuery = upcomingBookingsQuery(todayKey);
  const countsQuery = upcomingCountsQuery(todayKey);

  const [
    windowBookings,
    blocks,
    monthlyRows,
    residents,
    activeApartmentRows,
    topApartmentRows,
    upcomingRows,
    upcomingCounts,
  ] = await Promise.all([
    query<DashboardBookingRow & QueryResultRow>(windowQuery.text, windowQuery.params),
    query<DashboardBlockRow & QueryResultRow>(blocksQuery.text, blocksQuery.params),
    query<DashboardMonthlyRow & QueryResultRow>(monthlyQuery.text, monthlyQuery.params),
    query<DashboardResidentRow & QueryResultRow>(residentsSql.text, residentsSql.params),
    query<DashboardApartmentRow & QueryResultRow>(activeApartmentsSql.text, activeApartmentsSql.params),
    query<DashboardTopApartmentRow & QueryResultRow>(topApartmentsSql.text, topApartmentsSql.params),
    query<DashboardBookingRow & QueryResultRow>(upcomingQuery.text, upcomingQuery.params),
    query<DashboardCountRow & QueryResultRow>(countsQuery.text, countsQuery.params),
  ]);

  return buildDashboardSnapshot(
    {
      todayKey,
      windowBookings,
      blocks,
      monthlyRows,
      residents,
      activeApartmentRows,
      topApartmentRows,
      upcomingRows,
      upcomingCounts: upcomingCounts[0] ?? { upcoming_count: 0, pending_count: 0 },
    },
    now
  );
}
