import type {
  DashboardBooking,
  DashboardCommunity,
  DashboardDay,
  DashboardMeal,
  DashboardMonthlyPoint,
  DashboardService,
  DashboardSnapshot,
  DashboardWeekSummary,
} from "./dashboard-types";
import type {
  DashboardApartmentRow,
  DashboardBlockRow,
  DashboardBookingRow,
  DashboardCountRow,
  DashboardMonthlyRow,
  DashboardResidentRow,
  DashboardTopApartmentRow,
} from "./dashboard-queries";

export const TABLES_PER_SERVICE = 6;
const MEALS: DashboardMeal[] = ["lunch", "dinner"];
const MONTH_NAMES = [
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

export interface DashboardSourceData {
  todayKey: string;
  windowBookings: DashboardBookingRow[];
  blocks: DashboardBlockRow[];
  monthlyRows: DashboardMonthlyRow[];
  residents: DashboardResidentRow[];
  activeApartmentRows: DashboardApartmentRow[];
  topApartmentRows: DashboardTopApartmentRow[];
  upcomingRows: DashboardBookingRow[];
  upcomingCounts: DashboardCountRow;
}

/** Add whole calendar days to a YYYY-MM-DD key without using local time. */
export function addCalendarDays(dayKey: string, amount: number): string {
  const [year, month, day] = dayKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + amount));
  return date.toISOString().slice(0, 10);
}

/** Twelve YYYY-MM keys ending with the month containing todayKey. */
export function buildMonthKeys(todayKey: string): string[] {
  const [year, month] = todayKey.split("-").map(Number);
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 - (11 - index), 1));
    return date.toISOString().slice(0, 7);
  });
}

/** Human month label such as "diciembre de 2026", stable in every timezone. */
export function formatMonthLabel(monthKey: string, short = false): string {
  const [year, month] = monthKey.split("-").map(Number);
  const name = MONTH_NAMES[month - 1] ?? "";
  if (short) return name;
  return `${name} de ${year}`;
}

function findBlockReason(
  blocks: DashboardBlockRow[],
  day: string,
  mealType: DashboardMeal
): string | null {
  const block = blocks.find(
    (item) =>
      item.day === day &&
      (item.meal_type === "both" || item.meal_type === mealType)
  );
  return block?.reason ?? null;
}

function isBlocked(
  blocks: DashboardBlockRow[],
  day: string,
  mealType: DashboardMeal
): boolean {
  return findBlockReason(blocks, day, mealType) !== null;
}

function distinctTables(rows: DashboardBookingRow[]): number[] {
  return Array.from(new Set(rows.flatMap((row) => row.tables ?? [])))
    .filter((table) => Number.isInteger(table) && table >= 1 && table <= 6)
    .sort((a, b) => a - b);
}

function buildService(
  rows: DashboardBookingRow[],
  blocks: DashboardBlockRow[],
  day: string,
  mealType: DashboardMeal
): DashboardService {
  const activeRows = rows.filter((row) => row.meal_type === mealType);
  const tables = distinctTables(activeRows);

  return {
    mealType,
    bookings: activeRows.length,
    diners: activeRows.reduce((sum, row) => sum + row.number_of_people, 0),
    pending: activeRows.filter((row) => row.status === "pending").length,
    tables,
    fire: activeRows.filter((row) => row.preparar_fuego).length,
    oven: activeRows.filter((row) => row.reserva_horno).length,
    withoutCleaningService: activeRows.filter(
      (row) => row.no_cleaning_service
    ).length,
    blockedReason: findBlockReason(blocks, day, mealType),
  };
}

function buildToday(
  todayKey: string,
  windowBookings: DashboardBookingRow[],
  blocks: DashboardBlockRow[]
): DashboardDay {
  const todayRows = windowBookings.filter((row) => row.day === todayKey);
  return {
    dateKey: todayKey,
    services: {
      lunch: buildService(todayRows, blocks, todayKey, "lunch"),
      dinner: buildService(todayRows, blocks, todayKey, "dinner"),
    },
  };
}

function buildWeekSummary(
  todayKey: string,
  windowBookings: DashboardBookingRow[],
  blocks: DashboardBlockRow[]
): DashboardWeekSummary {
  const endDay = addCalendarDays(todayKey, 6);
  const previousStart = addCalendarDays(todayKey, -7);
  const previousEnd = addCalendarDays(todayKey, -1);
  const isInRange = (day: string, start: string, end: string) =>
    day >= start && day <= end;

  const currentRows = windowBookings.filter((row) =>
    isInRange(row.day, todayKey, endDay)
  );
  const previousRows = windowBookings.filter((row) =>
    isInRange(row.day, previousStart, previousEnd)
  );

  let reservedTables = 0;
  let availableTables = 0;
  for (let offset = 0; offset < 7; offset += 1) {
    const day = addCalendarDays(todayKey, offset);
    for (const mealType of MEALS) {
      if (isBlocked(blocks, day, mealType)) continue;
      availableTables += TABLES_PER_SERVICE;
      const slotRows = currentRows.filter(
        (row) => row.day === day && row.meal_type === mealType
      );
      reservedTables += distinctTables(slotRows).length;
    }
  }

  const bookings = currentRows.length;
  const previousBookings = previousRows.length;
  const rawChange =
    previousBookings > 0
      ? ((bookings - previousBookings) / previousBookings) * 100
      : null;
  const roundedChange =
    rawChange === null ? null : Math.round(rawChange * 10) / 10;

  return {
    startDateKey: todayKey,
    endDateKey: endDay,
    bookings,
    diners: currentRows.reduce((sum, row) => sum + row.number_of_people, 0),
    previousBookings,
    changePercent: roundedChange === 0 ? 0 : roundedChange,
    reservedTables,
    availableTables,
    occupancyPercent:
      availableTables > 0
        ? Math.round((reservedTables / availableTables) * 100)
        : null,
  };
}

function mapUpcomingBooking(row: DashboardBookingRow): DashboardBooking {
  return {
    id: row.id,
    dateKey: row.day,
    mealType: row.meal_type,
    apartmentNumber: row.apartment_number,
    numberOfPeople: row.number_of_people,
    tables: [...(row.tables ?? [])].sort((a, b) => a - b),
    status: row.status as DashboardBooking["status"],
    fire: row.preparar_fuego,
    oven: row.reserva_horno,
    withoutCleaningService: row.no_cleaning_service,
  };
}

function buildMonthly(
  todayKey: string,
  rows: DashboardMonthlyRow[]
): { monthly: DashboardMonthlyPoint[]; serviceMix: Record<DashboardMeal, number> } {
  const monthKeys = buildMonthKeys(todayKey);
  const monthKeySet = new Set(monthKeys);
  const rowsInWindow = rows.filter((row) => monthKeySet.has(row.month_key));
  const monthly = monthKeys.map((monthKey) => {
    const monthRows = rowsInWindow.filter((row) => row.month_key === monthKey);
    return {
      monthKey,
      count: monthRows.reduce((sum, row) => sum + row.count, 0),
      diners: monthRows.reduce((sum, row) => sum + row.diners, 0),
    };
  });

  const serviceMix: Record<DashboardMeal, number> = { lunch: 0, dinner: 0 };
  for (const row of rowsInWindow) {
    if (row.meal_type === "lunch" || row.meal_type === "dinner") {
      serviceMix[row.meal_type] += row.count;
    }
  }
  return { monthly, serviceMix };
}

function buildCommunity(
  residents: DashboardResidentRow[],
  activeApartmentRows: DashboardApartmentRow[],
  topApartmentRows: DashboardTopApartmentRow[]
): DashboardCommunity {
  const registered = Array.from(
    new Set(
      residents
        .map((row) => row.apartment_number)
        .filter(
          (apartment): apartment is number =>
            Number.isInteger(apartment) && apartment >= 1 && apartment <= 48
        )
    )
  ).sort((a, b) => a - b);
  const registeredSet = new Set(registered);
  const active = Array.from(
    new Set(activeApartmentRows.map((row) => row.apartment_number))
  )
    .filter((apartment) => registeredSet.has(apartment))
    .sort((a, b) => a - b);

  return {
    registeredApartments: registered,
    activeApartments: active,
    newResidentsThisMonth: residents.filter((row) => row.is_new).length,
    topApartments: topApartmentRows
      .filter((row) => Number.isInteger(row.apartment_number))
      .map((row) => ({
        apartmentNumber: row.apartment_number,
        bookings: row.bookings,
      })),
  };
}

/**
 * Pure snapshot builder. It receives already-filtered, non-cancelled booking
 * rows so the same fixture can be verified without a database connection.
 */
export function buildDashboardSnapshot(
  source: DashboardSourceData,
  now: Date
): DashboardSnapshot {
  const {
    todayKey,
    windowBookings,
    blocks,
    monthlyRows,
    residents,
    activeApartmentRows,
    topApartmentRows,
    upcomingRows,
    upcomingCounts,
  } = source;
  const { monthly, serviceMix } = buildMonthly(todayKey, monthlyRows);

  return {
    generatedAt: now.toISOString(),
    timeZone: "Europe/Madrid",
    todayKey,
    today: buildToday(todayKey, windowBookings, blocks),
    week: buildWeekSummary(todayKey, windowBookings, blocks),
    upcoming: upcomingRows.map(mapUpcomingBooking),
    upcomingCount: upcomingCounts.upcoming_count,
    pendingCount: upcomingCounts.pending_count,
    monthly,
    serviceMix,
    community: buildCommunity(
      residents,
      activeApartmentRows,
      topApartmentRows
    ),
  };
}
