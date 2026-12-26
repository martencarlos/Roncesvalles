import type { QueryResultRow } from "pg";
import type { ActivityAction, IActivityLog } from "@/models/ActivityLog";
import {
  buildActivityCountQuery,
  buildActivityFacetsQuery,
  buildActivityListQuery,
  type ActivityQueryFilters,
} from "@/lib/activity-query";
import { classifyActivity } from "@/lib/activity-classification";
import type {
  ActivityFacets,
  ActivityLogEntry,
} from "@/lib/activity-types";
import { query } from "@/lib/postgres";

interface ActivityLogRow extends QueryResultRow {
  id: string;
  action: ActivityAction;
  apartment_number: number | null;
  user_id: string;
  target_user_id: string | null;
  details: string;
  timestamp: Date;
}

interface ActivityEntryRow extends ActivityLogRow {
  actor_name: string | null;
  actor_role: string | null;
  target_name: string | null;
}

export type ActivityLogFilters = ActivityQueryFilters;

export function mapActivityLog(row: ActivityLogRow): IActivityLog {
  return {
    _id: row.id,
    action: row.action,
    ...(row.apartment_number !== null ? { apartmentNumber: row.apartment_number } : {}),
    userId: row.user_id,
    ...(row.target_user_id !== null ? { targetUserId: row.target_user_id } : {}),
    details: row.details,
    timestamp: row.timestamp,
  };
}

export function mapActivityEntry(row: ActivityEntryRow): ActivityLogEntry {
  const classification = classifyActivity(row.action, row.details);
  return {
    _id: row.id,
    action: row.action,
    ...classification,
    ...(row.apartment_number !== null
      ? { apartmentNumber: row.apartment_number }
      : {}),
    userId: row.user_id,
    ...(row.target_user_id !== null ? { targetUserId: row.target_user_id } : {}),
    details: row.details,
    timestamp: new Date(row.timestamp).toISOString(),
    actorName: row.actor_name,
    actorRole: row.actor_role,
    targetName: row.target_name,
  };
}

export async function listActivityLogs(
  filters: ActivityLogFilters & { limit: number; offset: number }
): Promise<ActivityLogEntry[]> {
  const { limit, offset, ...queryFilters } = filters;
  const built = buildActivityListQuery(queryFilters, limit, offset);
  const rows = await query<ActivityEntryRow>(built.text, built.values);
  return rows.map(mapActivityEntry);
}

export async function countActivityLogs(
  filters: ActivityLogFilters = {}
): Promise<number> {
  const built = buildActivityCountQuery(filters);
  const rows = await query<{ count: number }>(built.text, built.values);
  return rows[0].count;
}

export async function getActivityFacets(
  filters: ActivityLogFilters = {}
): Promise<ActivityFacets> {
  const built = buildActivityFacetsQuery(filters);
  const rows = await query<ActivityFacets>(built.text, built.values);
  return (
    rows[0] ?? {
      all: 0,
      booking: 0,
      user: 0,
      feedback: 0,
      block: 0,
      other: 0,
    }
  );
}

export async function createActivityLog(input: {
  action: ActivityAction;
  apartmentNumber?: number;
  userId: string;
  targetUserId?: string;
  details: string;
  timestamp?: Date;
}): Promise<IActivityLog> {
  const rows = await query<ActivityLogRow>(
    `INSERT INTO activity_logs (action, apartment_number, user_id, target_user_id, details, timestamp)
     VALUES ($1, $2, $3, $4, $5, COALESCE($6, now()))
     RETURNING *`,
    [
      input.action,
      input.apartmentNumber ?? null,
      input.userId,
      input.targetUserId ?? null,
      input.details,
      input.timestamp ?? null,
    ]
  );
  return mapActivityLog(rows[0]);
}
