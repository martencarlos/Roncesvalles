import assert from "node:assert/strict";
import test from "node:test";
import {
  addCalendarDays,
  buildDashboardSnapshot,
  buildMonthKeys,
  formatMonthLabel,
  TABLES_PER_SERVICE,
} from "../src/lib/dashboard-model.ts";

const TODAY = "2026-12-26";
const NOW = new Date("2026-12-26T10:00:00.000Z");

function booking(overrides) {
  return {
    id: "booking",
    day: TODAY,
    meal_type: "lunch",
    apartment_number: 12,
    number_of_people: 4,
    tables: [1],
    status: "pending",
    preparar_fuego: false,
    reserva_horno: false,
    no_cleaning_service: false,
    ...overrides,
  };
}

function source(overrides = {}) {
  return {
    todayKey: TODAY,
    windowBookings: [],
    blocks: [],
    monthlyRows: [],
    residents: [],
    activeApartmentRows: [],
    topApartmentRows: [],
    upcomingRows: [],
    upcomingCounts: { upcoming_count: 0, pending_count: 0 },
    ...overrides,
  };
}

test("calendar helpers cross year and leap boundaries without local time", () => {
  assert.equal(addCalendarDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addCalendarDays("2027-01-01", -1), "2026-12-31");
  assert.equal(addCalendarDays("2028-02-28", 1), "2028-02-29");
  assert.deepEqual(buildMonthKeys(TODAY), [
    "2026-01",
    "2026-02",
    "2026-03",
    "2026-04",
    "2026-05",
    "2026-06",
    "2026-07",
    "2026-08",
    "2026-09",
    "2026-10",
    "2026-11",
    "2026-12",
  ]);
  assert.equal(buildMonthKeys("2027-02-01")[0], "2026-03");
  assert.equal(formatMonthLabel("2026-12", true), "dic");
  assert.equal(formatMonthLabel("2026-01"), "ene de 2026");
});

test("snapshot counts only active services and excludes blocked capacity", () => {
  const snapshot = buildDashboardSnapshot(
    source({
      windowBookings: [
        booking({ id: "lunch-4", number_of_people: 4, tables: [1, 2], preparar_fuego: true, reserva_horno: true }),
        booking({ id: "lunch-2", apartment_number: 7, number_of_people: 2, tables: [3], status: "completed" }),
        booking({ id: "dinner-6", meal_type: "dinner", number_of_people: 6, tables: [4, 2], no_cleaning_service: true }),
        booking({ id: "tomorrow", day: "2026-12-27", number_of_people: 3, tables: [1], preparar_fuego: true }),
        booking({ id: "new-years-eve", day: "2026-12-31", meal_type: "dinner", apartment_number: 3, number_of_people: 8, tables: [6, 3, 5], status: "completed" }),
        booking({ id: "new-year", day: "2027-01-01", apartment_number: 9, number_of_people: 2, tables: [1] }),
        booking({ id: "previous-1", day: "2026-12-19", number_of_people: 5, tables: [1], status: "completed" }),
        booking({ id: "previous-2", day: "2026-12-23", meal_type: "dinner", number_of_people: 4, tables: [6], status: "completed" }),
        booking({ id: "previous-3", day: "2026-12-25", apartment_number: 7, number_of_people: 2, tables: [2] }),
        booking({ id: "too-old", day: "2026-12-18", number_of_people: 99, tables: [1] }),
        booking({ id: "too-far", day: "2027-01-03", number_of_people: 99, tables: [1] }),
      ],
      blocks: [
        { day: "2026-12-28", meal_type: "both", reason: "Junta general ordinaria" },
        { day: "2026-12-31", meal_type: "lunch", reason: "Junta general extraordinaria" },
        { day: "2026-12-19", meal_type: "both", reason: "Fuera de la ventana" },
      ],
      monthlyRows: [
        { month_key: "2026-01", meal_type: "lunch", count: 3, diners: 10 },
        { month_key: "2026-01", meal_type: "dinner", count: 1, diners: 4 },
        { month_key: "2026-12", meal_type: "lunch", count: 5, diners: 20 },
        { month_key: "2026-12", meal_type: "dinner", count: 3, diners: 12 },
        { month_key: "2025-12", meal_type: "dinner", count: 99, diners: 99 },
      ],
      residents: [
        { apartment_number: 1, is_new: false },
        { apartment_number: 7, is_new: false },
        { apartment_number: 12, is_new: true },
        { apartment_number: 42, is_new: false },
        { apartment_number: 43, is_new: true },
      ],
      activeApartmentRows: [
        { apartment_number: 12 },
        { apartment_number: 7 },
        { apartment_number: 12 },
        { apartment_number: 3 },
      ],
      topApartmentRows: [
        { apartment_number: 12, bookings: 14 },
        { apartment_number: 7, bookings: 9 },
      ],
      upcomingRows: [
        booking({ id: "lunch-4", tables: [2, 1], preparar_fuego: true, reserva_horno: true }),
        booking({ id: "dinner-6", meal_type: "dinner", apartment_number: 12, number_of_people: 6, tables: [4, 2], no_cleaning_service: true }),
        booking({ id: "tomorrow", day: "2026-12-27", number_of_people: 3, tables: [1], preparar_fuego: true }),
      ],
      upcomingCounts: { upcoming_count: 9, pending_count: 7 },
    }),
    NOW
  );

  assert.equal(snapshot.generatedAt, NOW.toISOString());
  assert.equal(snapshot.timeZone, "Europe/Madrid");
  assert.equal(snapshot.todayKey, TODAY);

  const lunch = snapshot.today.services.lunch;
  assert.equal(lunch.bookings, 2);
  assert.equal(lunch.diners, 6);
  assert.equal(lunch.pending, 1);
  assert.deepEqual(lunch.tables, [1, 2, 3]);
  assert.equal(lunch.fire, 1);
  assert.equal(lunch.oven, 1);
  assert.equal(lunch.withoutCleaningService, 0);
  assert.equal(lunch.blockedReason, null);

  const dinner = snapshot.today.services.dinner;
  assert.equal(dinner.bookings, 1);
  assert.equal(dinner.diners, 6);
  assert.equal(dinner.pending, 1);
  assert.deepEqual(dinner.tables, [2, 4]);
  assert.equal(dinner.withoutCleaningService, 1);

  // 14 weekly services minus two blocked on the 28th and one on the 31st.
  assert.equal(snapshot.week.availableTables, 11 * TABLES_PER_SERVICE);
  assert.equal(snapshot.week.reservedTables, 10);
  assert.equal(snapshot.week.occupancyPercent, 15);
  assert.equal(snapshot.week.bookings, 6);
  assert.equal(snapshot.week.diners, 25);
  assert.equal(snapshot.week.previousBookings, 3);
  assert.equal(snapshot.week.changePercent, 100);
  assert.equal(snapshot.week.startDateKey, "2026-12-26");
  assert.equal(snapshot.week.endDateKey, "2027-01-01");

  assert.equal(snapshot.upcoming.length, 3);
  assert.deepEqual(snapshot.upcoming[0].tables, [1, 2]);
  assert.equal(snapshot.upcoming[0].fire, true);
  assert.equal(snapshot.upcoming[0].oven, true);
  assert.equal(snapshot.upcomingCount, 9);
  assert.equal(snapshot.pendingCount, 7);

  assert.equal(snapshot.monthly.length, 12);
  assert.equal(snapshot.monthly[0].monthKey, "2026-01");
  assert.deepEqual(snapshot.monthly[0], { monthKey: "2026-01", count: 4, diners: 14 });
  assert.equal(snapshot.monthly[11].monthKey, "2026-12");
  assert.deepEqual(snapshot.monthly[11], { monthKey: "2026-12", count: 8, diners: 32 });
  assert.equal(snapshot.monthly[5].count, 0);
  assert.deepEqual(snapshot.serviceMix, { lunch: 8, dinner: 4 });

  assert.deepEqual(snapshot.community.registeredApartments, [1, 7, 12, 42, 43]);
  assert.deepEqual(snapshot.community.activeApartments, [7, 12]);
  assert.equal(snapshot.community.newResidentsThisMonth, 2);
  assert.deepEqual(snapshot.community.topApartments, [
    { apartmentNumber: 12, bookings: 14 },
    { apartmentNumber: 7, bookings: 9 },
  ]);
});

test("empty dashboard returns honest zeros instead of misleading percentages", () => {
  const snapshot = buildDashboardSnapshot(source({ todayKey: "2027-01-04" }), NOW);

  assert.equal(snapshot.week.bookings, 0);
  assert.equal(snapshot.week.diners, 0);
  assert.equal(snapshot.week.previousBookings, 0);
  assert.equal(snapshot.week.changePercent, null);
  assert.equal(snapshot.week.reservedTables, 0);
  assert.equal(snapshot.week.availableTables, 84);
  assert.equal(snapshot.week.occupancyPercent, 0);
  assert.equal(snapshot.today.services.lunch.bookings, 0);
  assert.deepEqual(snapshot.today.services.dinner.tables, []);
  assert.equal(snapshot.upcoming.length, 0);
  assert.equal(snapshot.community.activeApartments.length, 0);
  assert.ok(snapshot.monthly.every((month) => month.count === 0 && month.diners === 0));
});

test("a fully blocked week has no fake occupancy percentage", () => {
  const blocks = Array.from({ length: 7 }, (_, offset) => ({
    day: addCalendarDays("2026-12-28", offset),
    meal_type: "both",
    reason: "Junta general ordinaria",
  }));
  const snapshot = buildDashboardSnapshot(
    source({ todayKey: "2026-12-28", blocks }),
    NOW
  );

  assert.equal(snapshot.week.availableTables, 0);
  assert.equal(snapshot.week.reservedTables, 0);
  assert.equal(snapshot.week.occupancyPercent, null);
  assert.equal(snapshot.today.services.lunch.blockedReason, "Junta general ordinaria");
  assert.equal(snapshot.today.services.dinner.blockedReason, "Junta general ordinaria");
});

test("negative and zero changes round cleanly", () => {
  const base = booking({ id: "previous-1", day: "2026-12-25" });
  const previous = Array.from({ length: 3 }, (_, index) => ({ ...base, id: `previous-${index}` }));
  const current = booking({ id: "current", day: TODAY });
  const negative = buildDashboardSnapshot(
    source({ windowBookings: [...previous, current], upcomingRows: [current], upcomingCounts: { upcoming_count: 1, pending_count: 1 } }),
    NOW
  );
  assert.equal(negative.week.changePercent, -66.7);

  const unchanged = buildDashboardSnapshot(
    source({ windowBookings: [booking({ id: "a", day: "2026-12-25" }), booking({ id: "b", day: TODAY })] }),
    NOW
  );
  assert.equal(unchanged.week.changePercent, 0);
  assert.equal(Object.is(unchanged.week.changePercent, -0), false);
});
