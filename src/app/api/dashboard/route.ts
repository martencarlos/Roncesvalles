export const dynamic = 'force-dynamic';
// src/app/api/dashboard/route.ts
import { NextResponse } from "next/server";
import { subMonths, startOfMonth, endOfMonth } from "date-fns";
import { authenticate } from "@/lib/auth-utils";
import { query } from "@/lib/postgres";
import { findUsersByIds } from "@/lib/repositories/users";
import { listRecentSuccessfulLoginEvents } from "@/lib/repositories/login-events";

export async function GET() {
  try {
    const user = await authenticate(["it_admin"]);

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [userStats, bookingStats, loginStats] = await Promise.all([
      getUserStats(),
      getBookingStats(),
      getLoginStats(),
    ]);

    return NextResponse.json({
      userStats: {
        ...userStats,
        loginActivity: loginStats.loginActivity,
      },
      bookingStats,
    });
  } catch (error) {
    console.error('Error in dashboard API:', error);
    return NextResponse.json({ error: "Failed to fetch dashboard data" }, { status: 500 });
  }
}

async function countRows(sql: string, params: unknown[] = []): Promise<number> {
  const rows = await query<{ count: number }>(sql, params);
  return rows[0].count;
}

const MONTH_NAMES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

async function getLoginStats() {
  const today = new Date();
  const twelveMonthsAgo = new Date();
  twelveMonthsAgo.setMonth(today.getMonth() - 11);
  twelveMonthsAgo.setDate(1);
  twelveMonthsAgo.setHours(0, 0, 0, 0);

  const [monthlyLoginData, userLoginCounts, totalLogins] = await Promise.all([
    query<{ year: number; month: number; count: number }>(
      `SELECT EXTRACT(YEAR FROM timestamp AT TIME ZONE 'UTC')::int AS year,
              EXTRACT(MONTH FROM timestamp AT TIME ZONE 'UTC')::int AS month,
              count(*)::int AS count
       FROM login_events
       WHERE success = true AND timestamp >= $1
       GROUP BY 1, 2
       ORDER BY 1, 2`,
      [twelveMonthsAgo]
    ),
    query<{ user_id: string; count: number }>(
      `SELECT user_id, count(*)::int AS count
       FROM login_events
       WHERE success = true
       GROUP BY user_id
       ORDER BY count DESC, user_id ASC
       LIMIT 50`
    ),
    countRows('SELECT count(*)::int AS count FROM login_events WHERE success = true'),
  ]);

  const users = await findUsersByIds(userLoginCounts.map((entry) => entry.user_id));
  const userMap = new Map(users.map((user) => [user._id, user]));
  const loginsByUser = userLoginCounts.map((loginEntry) => {
    const userDetails = userMap.get(loginEntry.user_id);
    return {
      userId: loginEntry.user_id,
      name: userDetails?.name || "Usuario desconocido",
      apartmentNumber: userDetails?.apartmentNumber,
      count: loginEntry.count,
    };
  });

  const recentLogins = await listRecentSuccessfulLoginEvents(100);
  const recentUserIds = [...new Set(recentLogins.map((login) => login.userId))];
  const recentUsers = await findUsersByIds(recentUserIds);
  const recentUserMap = new Map(recentUsers.map((user) => [user._id, user]));
  const processedRecentLogins = recentLogins.map((login) => {
    const loginUser = recentUserMap.get(login.userId);
    return {
      id: login._id,
      userId: login.userId,
      userName: loginUser?.name || "Usuario desconocido",
      apartmentNumber: loginUser?.apartmentNumber,
      timestamp: login.timestamp,
      deviceType: login.deviceType,
      browser: login.browser,
      location: login.location,
      ipAddress: login.ipAddress,
    };
  });

  const loginsByMonth = Array(12).fill(0).map((_, index) => {
    const monthIndex = (today.getMonth() - 11 + index + 12) % 12;
    const year = today.getFullYear() - (monthIndex > today.getMonth() ? 1 : 0);
    return { month: MONTH_NAMES[monthIndex], year, count: 0 };
  });

  monthlyLoginData.forEach((item) => {
    const monthIndex = item.month - 1;
    const targetIndex = loginsByMonth.findIndex(
      (month) => month.month === MONTH_NAMES[monthIndex] && month.year === item.year
    );
    if (targetIndex !== -1) {
      loginsByMonth[targetIndex].count = item.count;
    }
  });

  return {
    loginActivity: {
      totalLogins,
      loginsByUser,
      recentLogins: processedRecentLogins,
      loginsByMonth: loginsByMonth.map((month) => ({ month: month.month, count: month.count })),
    },
  };
}

async function getUserStats() {
  const now = new Date();
  const startOfCurrentMonth = startOfMonth(now);

  const [
    totalUsers,
    regularUsers,
    adminUsers,
    itAdmins,
    newUsersThisMonth,
    deviceUsageStats,
    totalPasswordResets,
    bookingsPerUser,
  ] = await Promise.all([
    countRows('SELECT count(*)::int AS count FROM users'),
    countRows("SELECT count(*)::int AS count FROM users WHERE role = 'user'"),
    countRows("SELECT count(*)::int AS count FROM users WHERE role = 'admin'"),
    countRows("SELECT count(*)::int AS count FROM users WHERE role = 'it_admin'"),
    countRows('SELECT count(*)::int AS count FROM users WHERE created_at >= $1', [startOfCurrentMonth]),
    query<{ device_type: string; count: number }>(
      `SELECT device_type, count(*)::int AS count
       FROM login_events WHERE success = true GROUP BY device_type`
    ),
    countRows('SELECT count(*)::int AS count FROM password_resets'),
    query<{ name: string; apartment_number: number | null; actions: number }>(
      `SELECT u.name, u.apartment_number, b.bookings::int AS actions
       FROM (
         SELECT user_id, count(*)::int AS bookings
         FROM bookings GROUP BY user_id ORDER BY bookings DESC, user_id ASC LIMIT 6
       ) b
       JOIN users u ON u.id = b.user_id
       ORDER BY b.bookings DESC, u.id ASC`
    ),
  ]);

  const newUsersTrend = await Promise.all(
    Array.from({ length: 12 }, (_, index) => {
      const month = subMonths(now, 11 - index);
      return countRows(
        'SELECT count(*)::int AS count FROM users WHERE created_at >= $1 AND created_at <= $2',
        [startOfMonth(month), endOfMonth(month)]
      );
    })
  );

  const totalDeviceCount = deviceUsageStats.reduce((sum, item) => sum + item.count, 0);
  const sessionsByDevice = { desktop: 0, mobile: 0, tablet: 0 };
  if (totalDeviceCount > 0) {
    deviceUsageStats.forEach((item) => {
      if (item.device_type in sessionsByDevice) {
        const deviceType = item.device_type as keyof typeof sessionsByDevice;
        sessionsByDevice[deviceType] = Math.round((item.count / totalDeviceCount) * 100);
      }
    });
  }

  const passwordResetTrends = await Promise.all(
    Array.from({ length: 12 }, async (_, index) => {
      const monthStart = startOfMonth(subMonths(now, 11 - index));
      const monthEnd = endOfMonth(subMonths(now, 11 - index));
      const monthIndex = (now.getMonth() - (11 - index) + 12) % 12;
      const count = await countRows(
        'SELECT count(*)::int AS count FROM password_resets WHERE created_at >= $1 AND created_at <= $2',
        [monthStart, monthEnd]
      );
      return { month: MONTH_NAMES[monthIndex], resets: count };
    })
  );

  const geographicData = await query<{ location: string; count: number }>(
    `SELECT location, count(*)::int AS count
     FROM login_events WHERE success = true
     GROUP BY location ORDER BY count DESC LIMIT 5`
  );
  const geographicDistribution = geographicData.map((item) => ({
    location: item.location || "Desconocido",
    count: item.count,
  }));
  const totalLogins = await countRows(
    'SELECT count(*)::int AS count FROM login_events WHERE success = true'
  );
  const topLocationsCount = geographicDistribution.reduce((sum, item) => sum + item.count, 0);
  if (topLocationsCount < totalLogins) {
    geographicDistribution.push({ location: "Otros", count: totalLogins - topLocationsCount });
  }

  return {
    totalUsers,
    usersByRole: { user: regularUsers, admin: adminUsers, it_admin: itAdmins },
    newUsersThisMonth,
    newUsersTrend,
    passwordResets: totalPasswordResets,
    passwordResetTrends,
    mostActiveUsers: bookingsPerUser.map((row) => ({
      name: row.name,
      ...(row.apartment_number !== null ? { apartmentNumber: row.apartment_number } : {}),
      actions: row.actions,
    })),
    sessionsByDevice,
    geographicDistribution,
  };
}

async function getBookingStats() {
  const now = new Date();
  const [
    totalBookings,
    totalConfirmed,
    totalPending,
    totalCancelledStatus,
    cancellationLogs,
    lunchBookings,
    dinnerBookings,
    bookingModifications,
    fuegoCount,
    hornoCount,
    attendeesData,
    mostBookedApartments,
    tableData,
  ] = await Promise.all([
    countRows('SELECT count(*)::int AS count FROM bookings'),
    countRows("SELECT count(*)::int AS count FROM bookings WHERE status = 'completed'"),
    countRows("SELECT count(*)::int AS count FROM bookings WHERE status = 'pending'"),
    countRows("SELECT count(*)::int AS count FROM bookings WHERE status = 'cancelled'"),
    countRows("SELECT count(*)::int AS count FROM activity_logs WHERE action = 'delete'"),
    countRows("SELECT count(*)::int AS count FROM bookings WHERE meal_type = 'lunch'"),
    countRows("SELECT count(*)::int AS count FROM bookings WHERE meal_type = 'dinner'"),
    countRows("SELECT count(*)::int AS count FROM activity_logs WHERE action = 'update'"),
    countRows('SELECT count(*)::int AS count FROM bookings WHERE preparar_fuego = true'),
    countRows('SELECT count(*)::int AS count FROM bookings WHERE reserva_horno = true'),
    query<{ total: number; count: number }>(
      `SELECT COALESCE(sum(number_of_people), 0)::int AS total, count(*)::int AS count
       FROM bookings WHERE status = 'completed'`
    ),
    query<{ apartment_number: number; bookings: number }>(
      `SELECT apartment_number, count(*)::int AS bookings
       FROM bookings GROUP BY apartment_number ORDER BY bookings DESC LIMIT 5`
    ),
    query<{ table_number: number; count: number }>(
      `SELECT t AS table_number, count(*)::int AS count
       FROM bookings b CROSS JOIN LATERAL unnest(b.tables) AS t
       GROUP BY t ORDER BY count DESC`
    ),
  ]);

  const bookingsByMonth = await Promise.all(
    Array.from({ length: 12 }, async (_, index) => {
      const monthStart = startOfMonth(subMonths(now, 11 - index));
      const monthEnd = endOfMonth(subMonths(now, 11 - index));
      const monthIndex = (now.getMonth() - (11 - index) + 12) % 12;
      const count = await countRows(
        'SELECT count(*)::int AS count FROM bookings WHERE date >= $1 AND date <= $2',
        [monthStart, monthEnd]
      );
      return { month: MONTH_NAMES[monthIndex], count };
    })
  );

  const averageAttendees = attendeesData[0].count > 0
    ? attendeesData[0].total / attendeesData[0].count
    : 0;
  const totalCancelled = totalCancelledStatus + cancellationLogs;

  return {
    totalBookings,
    totalConfirmed,
    totalPending,
    totalCancelled,
    bookingsByMonth,
    bookingsByType: { lunch: lunchBookings, dinner: dinnerBookings },
    averageAttendees,
    mostBookedApartments: mostBookedApartments.map((apt) => ({
      apartmentNumber: apt.apartment_number,
      bookings: apt.bookings,
    })),
    bookingModifications,
    bookingCancellations: totalCancelled,
    mostUsedTables: tableData.map((table) => ({
      tableNumber: table.table_number,
      count: table.count,
    })),
    additionalServices: { prepararFuego: fuegoCount, reservaHorno: hornoCount },
  };
}
