import { normalizeLegacyBooking } from './legacy-bookings.mjs';

const BOOKING_COLUMNS = [
  'apartment_number', 'date', 'meal_type', 'number_of_people', 'tables',
  'preparar_fuego', 'reserva_horno', 'status', 'internal_notes', 'user_id',
  'no_cleaning_service', 'cleaning_hours', 'created_at', 'updated_at', 'legacy_data',
];

function toId(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value;
  if (typeof value.toHexString === 'function') return value.toHexString();
  return String(value);
}

function toPlainJson(value) {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(toPlainJson);
  if (typeof value === 'object') {
    if (typeof value.toHexString === 'function') return value.toHexString();
    return Object.fromEntries(Object.entries(value).map(([key, nested]) => [key, toPlainJson(nested)]));
  }
  return value;
}

/**
 * Convert MongoDB documents into a canonical, driver-independent dataset.
 * This is also the source of truth used by the row-by-row verification script.
 */
export async function readMongoDataset(mongoDb) {
  const docs = async (name) => mongoDb.collection(name).find({}).sort({ _id: 1 }).toArray();
  const users = await docs('users');
  const bookings = await docs('bookings');
  const blockedDates = await docs('blockeddates');
  const activityLogs = await docs('activitylogs');
  const feedbacks = await docs('feedbacks');
  const loginEvents = await docs('loginevents');
  const notificationLogs = await docs('notificationlogs');
  const passwordResets = await docs('passwordresets');
  const pushSubscriptions = await docs('pushsubscriptions');

  const knownBookingFields = new Set([
    '_id', 'apartmentNumber', 'date', 'mealType', 'numberOfPeople', 'tables',
    'prepararFuego', 'reservaHorno', 'status', 'internalNotes', 'userId',
    'noCleaningService', 'cleaningHours', 'createdAt', 'updatedAt',
  ]);

  return {
    users: users.map((doc) => ({
      id: toId(doc._id),
      email: doc.email,
      name: doc.name,
      apartmentNumber: doc.apartmentNumber ?? null,
      hashedPassword: doc.hashedPassword,
      role: doc.role,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    })),
    bookings: bookings.map((doc) => {
      // Preserve __v and historical fields (finalAttendees, notes, reservaBrasa)
      // without exposing them to the current API contract.
      const legacyData = Object.fromEntries(
        Object.entries(doc)
          .filter(([key]) => !knownBookingFields.has(key))
          .map(([key, value]) => [key, toPlainJson(value)])
      );
      // Normalize the retired "confirmed" state while importing so a migrated
      // branch never contains bookings that are invisible to completed-only
      // billing reports. The original estimate is retained in legacyData.
      const normalized = normalizeLegacyBooking({
        status: doc.status,
        numberOfPeople: doc.numberOfPeople,
        legacyData,
      });

      return {
        id: toId(doc._id),
        apartmentNumber: doc.apartmentNumber,
        date: doc.date,
        mealType: doc.mealType,
        numberOfPeople: normalized.numberOfPeople,
        tables: [...doc.tables],
        prepararFuego: doc.prepararFuego ?? false,
        reservaHorno: doc.reservaHorno ?? false,
        status: normalized.status,
        internalNotes: doc.internalNotes ?? '',
        userId: doc.userId,
        noCleaningService: doc.noCleaningService ?? false,
        cleaningHours: doc.cleaningHours ?? null,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
        legacyData: normalized.legacyData,
      };
    }),
    blockedDates: blockedDates.map((doc) => ({
      id: toId(doc._id),
      date: doc.date,
      mealType: doc.mealType,
      reason: doc.reason,
      prepararFuego: doc.prepararFuego ?? false,
      createdBy: doc.createdBy,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    })),
    activityLogs: activityLogs.map((doc) => ({
      id: toId(doc._id),
      action: doc.action,
      apartmentNumber: doc.apartmentNumber ?? null,
      userId: doc.userId,
      targetUserId: toId(doc.targetUserId),
      details: doc.details,
      timestamp: doc.timestamp,
    })),
    feedbacks: feedbacks.map((doc) => ({
      id: toId(doc._id),
      name: doc.name,
      apartmentNumber: doc.apartmentNumber ?? null,
      email: doc.email,
      type: doc.type,
      content: doc.content,
      status: doc.status,
      userId: doc.userId,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    })),
    loginEvents: loginEvents.map((doc) => ({
      id: toId(doc._id),
      userId: doc.userId,
      timestamp: doc.timestamp,
      ipAddress: doc.ipAddress,
      userAgent: doc.userAgent,
      browser: doc.browser,
      deviceType: doc.deviceType,
      location: doc.location,
      success: doc.success,
      failureReason: doc.failureReason ?? null,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    })),
    notificationLogs: notificationLogs.map((doc) => ({
      id: toId(doc._id),
      title: doc.title,
      body: doc.body,
      tag: doc.tag ?? null,
      sentAt: doc.sentAt,
    })),
    passwordResets: passwordResets.map((doc) => ({
      id: toId(doc._id),
      userId: doc.userId,
      token: doc.token,
      expiresAt: doc.expiresAt,
      status: doc.status,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    })),
    pushSubscriptions: pushSubscriptions.map((doc) => ({
      id: toId(doc._id),
      userId: doc.userId,
      endpoint: doc.endpoint,
      keys: { p256dh: doc.keys.p256dh, auth: doc.keys.auth },
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    })),
  };
}

export function buildInsertStatements(dataset) {
  const valuesFor = {
    users: (row) => [
      row.id, row.email, row.name, row.apartmentNumber, row.hashedPassword, row.role,
      row.createdAt, row.updatedAt,
    ],
    bookings: (row) => [
      row.id, row.apartmentNumber, row.date, row.mealType, row.numberOfPeople,
      row.tables, row.prepararFuego, row.reservaHorno, row.status, row.internalNotes,
      row.userId, row.noCleaningService, row.cleaningHours, row.createdAt, row.updatedAt,
      JSON.stringify(row.legacyData),
    ],
    blockedDates: (row) => [
      row.id, row.date, row.mealType, row.reason, row.prepararFuego, row.createdBy,
      row.createdAt, row.updatedAt,
    ],
    activityLogs: (row) => [
      row.id, row.action, row.apartmentNumber, row.userId, row.targetUserId, row.details,
      row.timestamp,
    ],
    feedbacks: (row) => [
      row.id, row.name, row.apartmentNumber, row.email, row.type, row.content,
      row.status, row.userId, row.createdAt, row.updatedAt,
    ],
    loginEvents: (row) => [
      row.id, row.userId, row.timestamp, row.ipAddress, row.userAgent, row.browser,
      row.deviceType, row.location, row.success, row.failureReason, row.createdAt,
      row.updatedAt,
    ],
    notificationLogs: (row) => [
      row.id, row.title, row.body, row.tag, row.sentAt,
    ],
    passwordResets: (row) => [
      row.id, row.userId, row.token, row.expiresAt, row.status, row.createdAt,
      row.updatedAt,
    ],
    pushSubscriptions: (row) => [
      row.id, row.userId, row.endpoint, JSON.stringify(row.keys), row.createdAt,
      row.updatedAt,
    ],
  };

  return [
    {
      table: 'users',
      columns: [
        'id', 'email', 'name', 'apartment_number', 'hashed_password', 'role',
        'created_at', 'updated_at',
      ],
      casts: ['text', 'text', 'text', 'int', 'text', 'text', 'timestamptz', 'timestamptz'],
      rows: dataset.users.map(valuesFor.users),
    },
    {
      table: 'bookings',
      columns: ['id', ...BOOKING_COLUMNS],
      casts: [
        'text', 'int', 'timestamptz', 'text', 'int', 'int[]', 'boolean', 'boolean', 'text',
        'text', 'text', 'boolean', 'double precision', 'timestamptz', 'timestamptz', 'jsonb',
      ],
      rows: dataset.bookings.map(valuesFor.bookings),
    },
    {
      table: 'blocked_dates',
      columns: [
        'id', 'date', 'meal_type', 'reason', 'preparar_fuego', 'created_by',
        'created_at', 'updated_at',
      ],
      casts: ['text', 'timestamptz', 'text', 'text', 'boolean', 'text', 'timestamptz', 'timestamptz'],
      rows: dataset.blockedDates.map(valuesFor.blockedDates),
    },
    {
      table: 'activity_logs',
      columns: ['id', 'action', 'apartment_number', 'user_id', 'target_user_id', 'details', 'timestamp'],
      casts: ['text', 'text', 'int', 'text', 'text', 'text', 'timestamptz'],
      rows: dataset.activityLogs.map(valuesFor.activityLogs),
    },
    {
      table: 'feedbacks',
      columns: [
        'id', 'name', 'apartment_number', 'email', 'type', 'content', 'status',
        'user_id', 'created_at', 'updated_at',
      ],
      casts: ['text', 'text', 'int', 'text', 'text', 'text', 'text', 'text', 'timestamptz', 'timestamptz'],
      rows: dataset.feedbacks.map(valuesFor.feedbacks),
    },
    {
      table: 'login_events',
      columns: [
        'id', 'user_id', 'timestamp', 'ip_address', 'user_agent', 'browser',
        'device_type', 'location', 'success', 'failure_reason', 'created_at', 'updated_at',
      ],
      casts: [
        'text', 'text', 'timestamptz', 'text', 'text', 'text', 'text', 'text',
        'boolean', 'text', 'timestamptz', 'timestamptz',
      ],
      rows: dataset.loginEvents.map(valuesFor.loginEvents),
    },
    {
      table: 'notification_logs',
      columns: ['id', 'title', 'body', 'tag', 'sent_at'],
      casts: ['text', 'text', 'text', 'text', 'timestamptz'],
      rows: dataset.notificationLogs.map(valuesFor.notificationLogs),
    },
    {
      table: 'password_resets',
      columns: ['id', 'user_id', 'token', 'expires_at', 'status', 'created_at', 'updated_at'],
      casts: ['text', 'text', 'text', 'timestamptz', 'text', 'timestamptz', 'timestamptz'],
      rows: dataset.passwordResets.map(valuesFor.passwordResets),
    },
    {
      table: 'push_subscriptions',
      columns: ['id', 'user_id', 'endpoint', 'keys', 'created_at', 'updated_at'],
      casts: ['text', 'text', 'text', 'jsonb', 'timestamptz', 'timestamptz'],
      rows: dataset.pushSubscriptions.map(valuesFor.pushSubscriptions),
    },
  ];
}

export async function readPostgresDataset(client) {
  const rows = async (table) => (await client.query(`SELECT * FROM ${table}`)).rows;
  const users = await rows('users');
  const bookings = await rows('bookings');
  const blockedDates = await rows('blocked_dates');
  const activityLogs = await rows('activity_logs');
  const feedbacks = await rows('feedbacks');
  const loginEvents = await rows('login_events');
  const notificationLogs = await rows('notification_logs');
  const passwordResets = await rows('password_resets');
  const pushSubscriptions = await rows('push_subscriptions');

  return {
    users: users.map((row) => ({
      id: row.id,
      email: row.email,
      name: row.name,
      apartmentNumber: row.apartment_number,
      hashedPassword: row.hashed_password,
      role: row.role,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })),
    bookings: bookings.map((row) => ({
      id: row.id,
      apartmentNumber: row.apartment_number,
      date: row.date,
      mealType: row.meal_type,
      numberOfPeople: row.number_of_people,
      tables: row.tables,
      prepararFuego: row.preparar_fuego,
      reservaHorno: row.reserva_horno,
      status: row.status,
      internalNotes: row.internal_notes,
      userId: row.user_id,
      noCleaningService: row.no_cleaning_service,
      cleaningHours: row.cleaning_hours,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      legacyData: row.legacy_data,
    })),
    blockedDates: blockedDates.map((row) => ({
      id: row.id,
      date: row.date,
      mealType: row.meal_type,
      reason: row.reason,
      prepararFuego: row.preparar_fuego,
      createdBy: row.created_by,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })),
    activityLogs: activityLogs.map((row) => ({
      id: row.id,
      action: row.action,
      apartmentNumber: row.apartment_number,
      userId: row.user_id,
      targetUserId: row.target_user_id,
      details: row.details,
      timestamp: row.timestamp,
    })),
    feedbacks: feedbacks.map((row) => ({
      id: row.id,
      name: row.name,
      apartmentNumber: row.apartment_number,
      email: row.email,
      type: row.type,
      content: row.content,
      status: row.status,
      userId: row.user_id,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })),
    loginEvents: loginEvents.map((row) => ({
      id: row.id,
      userId: row.user_id,
      timestamp: row.timestamp,
      ipAddress: row.ip_address,
      userAgent: row.user_agent,
      browser: row.browser,
      deviceType: row.device_type,
      location: row.location,
      success: row.success,
      failureReason: row.failure_reason,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })),
    notificationLogs: notificationLogs.map((row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      tag: row.tag,
      sentAt: row.sent_at,
    })),
    passwordResets: passwordResets.map((row) => ({
      id: row.id,
      userId: row.user_id,
      token: row.token,
      expiresAt: row.expires_at,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })),
    pushSubscriptions: pushSubscriptions.map((row) => ({
      id: row.id,
      userId: row.user_id,
      endpoint: row.endpoint,
      keys: { p256dh: row.keys.p256dh, auth: row.keys.auth },
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })),
  };
}

export const DATASET_KEYS = [
  'users', 'bookings', 'blockedDates', 'activityLogs', 'feedbacks',
  'loginEvents', 'notificationLogs', 'passwordResets', 'pushSubscriptions',
];
