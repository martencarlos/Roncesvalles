import type { QueryResultRow } from 'pg';
import type { ILoginEvent, LoginDeviceType } from '@/models/LoginEvent';
import { query } from '@/lib/postgres';

interface LoginEventRow extends QueryResultRow {
  id: string;
  user_id: string;
  timestamp: Date;
  ip_address: string;
  user_agent: string;
  browser: string;
  device_type: LoginDeviceType;
  location: string;
  success: boolean;
  failure_reason: string | null;
  created_at: Date;
  updated_at: Date;
}

export function mapLoginEvent(row: LoginEventRow): ILoginEvent {
  return {
    _id: row.id,
    userId: row.user_id,
    timestamp: row.timestamp,
    ipAddress: row.ip_address,
    userAgent: row.user_agent,
    browser: row.browser,
    deviceType: row.device_type,
    location: row.location,
    success: row.success,
    ...(row.failure_reason !== null ? { failureReason: row.failure_reason } : {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function createLoginEvent(input: {
  userId: string;
  timestamp?: Date;
  ipAddress: string;
  userAgent: string;
  browser: string;
  deviceType: LoginDeviceType;
  location: string;
  success: boolean;
  failureReason?: string;
}): Promise<ILoginEvent> {
  const rows = await query<LoginEventRow>(
    `INSERT INTO login_events (
       user_id, timestamp, ip_address, user_agent, browser,
       device_type, location, success, failure_reason
     )
     VALUES ($1, COALESCE($2::timestamptz, now()), $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [
      input.userId,
      input.timestamp ?? null,
      input.ipAddress,
      input.userAgent,
      input.browser,
      input.deviceType,
      input.location,
      input.success,
      input.failureReason ?? null,
    ]
  );
  return mapLoginEvent(rows[0]);
}

export async function listRecentSuccessfulLoginEvents(limit: number): Promise<ILoginEvent[]> {
  const rows = await query<LoginEventRow>(
    `SELECT * FROM login_events
     WHERE success = true
     ORDER BY timestamp DESC, id DESC
     LIMIT $1`,
    [limit]
  );
  return rows.map(mapLoginEvent);
}
