import type {
  DashboardBlockMeal,
  DashboardBookingStatus,
  DashboardMeal,
} from "./dashboard-types";

/**
 * Stored booking and blocked-date instants represent midnight in the
 * community's local time. PostgreSQL's schema `slot_date` is a UTC date and
 * can be one day behind, so the dashboard deliberately derives its calendar
 * days with `AT TIME ZONE 'Europe/Madrid'` instead.
 */
const COMMUNITY_DAY = "(date AT TIME ZONE 'Europe/Madrid')";
const COMMUNITY_MONTH = "date_trunc('month', date AT TIME ZONE 'Europe/Madrid')";

export interface DashboardQuery {
  text: string;
  params: unknown[];
}

export interface DashboardBookingRow {
  id: string;
  day: string;
  meal_type: DashboardMeal;
  apartment_number: number;
  number_of_people: number;
  tables: number[];
  status: DashboardBookingStatus;
  preparar_fuego: boolean;
  reserva_horno: boolean;
  no_cleaning_service: boolean;
}

export interface DashboardBlockRow {
  day: string;
  meal_type: DashboardBlockMeal;
  reason: string;
}

export interface DashboardMonthlyRow {
  month_key: string;
  meal_type: DashboardMeal;
  count: number;
  diners: number;
}

export interface DashboardResidentRow {
  apartment_number: number;
  is_new: boolean;
}

export interface DashboardTopApartmentRow {
  apartment_number: number;
  bookings: number;
}

export interface DashboardApartmentRow {
  apartment_number: number;
}

export interface DashboardCountRow {
  upcoming_count: number;
  pending_count: number;
}

/** Non-cancelled bookings from seven days ago through six days ahead. */
export function bookingWindowQuery(todayKey: string): DashboardQuery {
  return {
    text: `SELECT
             id,
             to_char(${COMMUNITY_DAY}, 'YYYY-MM-DD') AS day,
             meal_type,
             apartment_number,
             number_of_people,
             tables,
             status,
             preparar_fuego,
             reserva_horno,
             no_cleaning_service
           FROM bookings
           WHERE status <> 'cancelled'
             AND ${COMMUNITY_DAY}::date BETWEEN $1::date - 7 AND $1::date + 6
           ORDER BY ${COMMUNITY_DAY}, meal_type, id`,
    params: [todayKey],
  };
}

/** Blocks affecting today and the following six days. */
export function blockedWindowQuery(todayKey: string): DashboardQuery {
  return {
    text: `SELECT
             to_char(${COMMUNITY_DAY}, 'YYYY-MM-DD') AS day,
             meal_type,
             reason
           FROM blocked_dates
           WHERE ${COMMUNITY_DAY}::date BETWEEN $1::date AND $1::date + 6
           ORDER BY day, meal_type, id`,
    params: [todayKey],
  };
}

/** Monthly totals for the twelve community months ending with now's month. */
export function monthlyTrendQuery(now: Date): DashboardQuery {
  return {
    text: `WITH period AS (
             SELECT
               date_trunc('month', $1::timestamptz AT TIME ZONE 'Europe/Madrid') - interval '11 months' AS start_local,
               date_trunc('month', $1::timestamptz AT TIME ZONE 'Europe/Madrid') + interval '1 month' AS end_local
           )
           SELECT
             to_char(${COMMUNITY_MONTH}, 'YYYY-MM') AS month_key,
             meal_type,
             count(*)::int AS count,
             COALESCE(sum(number_of_people), 0)::int AS diners
           FROM bookings, period
           WHERE status <> 'cancelled'
             AND (date AT TIME ZONE 'Europe/Madrid') >= period.start_local
             AND (date AT TIME ZONE 'Europe/Madrid') < period.end_local
           GROUP BY 1, meal_type
           ORDER BY 1, meal_type`,
    params: [now],
  };
}

/** Registered resident mailboxes and which residents joined this month. */
export function residentsQuery(now: Date): DashboardQuery {
  return {
    text: `SELECT
             apartment_number,
             created_at >= (
               date_trunc('month', $1::timestamptz AT TIME ZONE 'Europe/Madrid') AT TIME ZONE 'Europe/Madrid'
             ) AS is_new
           FROM users
           WHERE role = 'user' AND apartment_number IS NOT NULL
           ORDER BY apartment_number`,
    params: [now],
  };
}

/** Registered apartments with activity during the last 30 calendar days. */
export function activeApartmentsQuery(todayKey: string): DashboardQuery {
  return {
    text: `SELECT DISTINCT apartment_number
           FROM bookings
           WHERE status <> 'cancelled'
             AND ${COMMUNITY_DAY}::date BETWEEN $1::date - 29 AND $1::date
           ORDER BY apartment_number`,
    params: [todayKey],
  };
}

/** The five busiest apartments during the twelve-month trend window. */
export function topApartmentsQuery(now: Date): DashboardQuery {
  return {
    text: `WITH period AS (
             SELECT
               date_trunc('month', $1::timestamptz AT TIME ZONE 'Europe/Madrid') - interval '11 months' AS start_local,
               date_trunc('month', $1::timestamptz AT TIME ZONE 'Europe/Madrid') + interval '1 month' AS end_local
           )
           SELECT apartment_number, count(*)::int AS bookings
           FROM bookings, period
           WHERE status <> 'cancelled'
             AND (date AT TIME ZONE 'Europe/Madrid') >= period.start_local
             AND (date AT TIME ZONE 'Europe/Madrid') < period.end_local
           GROUP BY apartment_number
           ORDER BY bookings DESC, apartment_number ASC
           LIMIT 5`,
    params: [now],
  };
}

/** The five next non-cancelled bookings, with lunch before dinner each day. */
export function upcomingBookingsQuery(todayKey: string): DashboardQuery {
  return {
    text: `SELECT
             id,
             to_char(${COMMUNITY_DAY}, 'YYYY-MM-DD') AS day,
             meal_type,
             apartment_number,
             number_of_people,
             tables,
             status,
             preparar_fuego,
             reserva_horno,
             no_cleaning_service
           FROM bookings
           WHERE status <> 'cancelled'
             AND ${COMMUNITY_DAY}::date >= $1::date
           ORDER BY ${COMMUNITY_DAY}, CASE meal_type WHEN 'lunch' THEN 0 ELSE 1 END, id
           LIMIT 5`,
    params: [todayKey],
  };
}

/** Totals for every upcoming non-cancelled booking and its pending subset. */
export function upcomingCountsQuery(todayKey: string): DashboardQuery {
  return {
    text: `SELECT
             count(*)::int AS upcoming_count,
             count(*) FILTER (WHERE status = 'pending')::int AS pending_count
           FROM bookings
           WHERE status <> 'cancelled'
             AND ${COMMUNITY_DAY}::date >= $1::date`,
    params: [todayKey],
  };
}
