export type DashboardMeal = "lunch" | "dinner";
export type DashboardBookingStatus = "pending" | "completed" | "cancelled";
export type DashboardBlockMeal = DashboardMeal | "both";

/**
 * One meal service on a concrete community calendar day.
 * Every number only includes bookings that have not been cancelled.
 */
export interface DashboardService {
  mealType: DashboardMeal;
  bookings: number;
  diners: number;
  pending: number;
  /** Distinct table numbers reserved for this service. */
  tables: number[];
  fire: number;
  oven: number;
  withoutCleaningService: number;
  /** Set when a Junta blocks this meal service. */
  blockedReason: string | null;
}

export interface DashboardDay {
  dateKey: string;
  services: Record<DashboardMeal, DashboardService>;
}

export interface DashboardWeekSummary {
  startDateKey: string;
  endDateKey: string;
  bookings: number;
  diners: number;
  previousBookings: number;
  /** Rounded to one decimal. Null when the previous window had no bookings. */
  changePercent: number | null;
  /** Distinct table/service combinations reserved in non-blocked services. */
  reservedTables: number;
  /** Table capacity of the non-blocked services in the seven-day window. */
  availableTables: number;
  /** Integer percentage, or null when every service is blocked. */
  occupancyPercent: number | null;
}

export interface DashboardBooking {
  id: string;
  dateKey: string;
  mealType: DashboardMeal;
  apartmentNumber: number;
  numberOfPeople: number;
  tables: number[];
  status: Exclude<DashboardBookingStatus, "cancelled">;
  fire: boolean;
  oven: boolean;
  withoutCleaningService: boolean;
}

export interface DashboardMonthlyPoint {
  /** YYYY-MM in the community time zone. */
  monthKey: string;
  count: number;
  diners: number;
}

export interface DashboardCommunity {
  /** Apartment numbers belonging to registered residents, ascending. */
  registeredApartments: number[];
  /** Registered apartments with a non-cancelled booking in the last 30 days. */
  activeApartments: number[];
  newResidentsThisMonth: number;
  /** Ranked by non-cancelled bookings in the trend window. */
  topApartments: { apartmentNumber: number; bookings: number }[];
}

export interface DashboardSnapshot {
  generatedAt: string;
  timeZone: "Europe/Madrid";
  todayKey: string;
  today: DashboardDay;
  week: DashboardWeekSummary;
  upcoming: DashboardBooking[];
  /** Non-cancelled bookings dated today or later. */
  upcomingCount: number;
  /** Upcoming bookings whose status is still pending. */
  pendingCount: number;
  /** Twelve months ending with the current community month. */
  monthly: DashboardMonthlyPoint[];
  /** Non-cancelled bookings split by meal type in the trend window. */
  serviceMix: Record<DashboardMeal, number>;
  community: DashboardCommunity;
}
