import type { ActivityAction } from "@/models/ActivityLog";
import type {
  ActivityCategory,
  ActivityFacets,
  ActivityKind,
} from "./activity-types";

export interface ActivityQueryFilters {
  apartmentNumber?: number;
  userId?: string;
  actions?: ActivityAction[];
  categories?: ActivityCategory[];
  kinds?: ActivityKind[];
  search?: string;
  from?: string;
  to?: string;
}

export const ACTIVITY_FROM_SQL = `FROM activity_logs l
  LEFT JOIN users actor ON actor.id = l.user_id
  LEFT JOIN users target ON target.id = l.target_user_id`;

const CONTENT_ACTION_SQL = "l.action IN ('create', 'update', 'delete')";
const FEEDBACK_TEXT_SQL = "l.details ILIKE '%feedback%'";
const BLOCK_TEXT_SQL = "l.details ILIKE '%bloqueo%'";

export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export function activityCategoryCondition(category: ActivityCategory): string {
  const booking = `(
    l.action IN ('create', 'update', 'delete', 'confirm')
    AND NOT (
      ${CONTENT_ACTION_SQL}
      AND (${FEEDBACK_TEXT_SQL} OR ${BLOCK_TEXT_SQL})
    )
  )`;
  const user = "l.action IN ('user_create', 'user_update', 'user_delete')";
  const feedback = `(${CONTENT_ACTION_SQL} AND ${FEEDBACK_TEXT_SQL})`;
  const block = `(${CONTENT_ACTION_SQL} AND ${BLOCK_TEXT_SQL} AND NOT ${FEEDBACK_TEXT_SQL})`;

  switch (category) {
    case "booking":
      return booking;
    case "user":
      return user;
    case "feedback":
      return feedback;
    case "block":
      return block;
    default:
      return `NOT (${booking} OR ${user} OR ${feedback} OR ${block})`;
  }
}

export function activityKindCondition(kind: ActivityKind): string {
  if (kind === "other") {
    return activityCategoryCondition("other");
  }

  const [category, operation] = kind.split("_") as [ActivityCategory, string];
  if (category === "feedback") {
    return `(l.action = '${operation}' AND ${FEEDBACK_TEXT_SQL})`;
  }
  if (category === "block") {
    return `(l.action = '${operation}' AND ${BLOCK_TEXT_SQL} AND NOT ${FEEDBACK_TEXT_SQL})`;
  }
  if (category === "booking") {
    const action = operation === "confirm" ? "confirm" : operation;
    return `(l.action = '${action}' AND NOT (${CONTENT_ACTION_SQL} AND (${FEEDBACK_TEXT_SQL} OR ${BLOCK_TEXT_SQL})))`;
  }
  return `l.action = '${kind}'`;
}

export function buildActivityWhere(filters: ActivityQueryFilters): {
  where: string;
  values: unknown[];
} {
  const conditions: string[] = [];
  const values: unknown[] = [];

  if (filters.apartmentNumber !== undefined) {
    values.push(filters.apartmentNumber);
    conditions.push(`l.apartment_number = $${values.length}`);
  }

  if (filters.userId !== undefined) {
    values.push(filters.userId);
    conditions.push(`l.user_id = $${values.length}`);
  }

  if (filters.actions !== undefined) {
    if (filters.actions.length === 0) {
      conditions.push("false");
    } else {
      values.push(filters.actions);
      conditions.push(`l.action = ANY($${values.length}::text[])`);
    }
  }

  if (filters.categories !== undefined) {
    if (filters.categories.length === 0) {
      conditions.push("false");
    } else {
      conditions.push(
        `(${filters.categories.map(activityCategoryCondition).join(" OR ")})`
      );
    }
  }

  if (filters.kinds !== undefined) {
    if (filters.kinds.length === 0) {
      conditions.push("false");
    } else {
      conditions.push(
        `(${filters.kinds.map(activityKindCondition).join(" OR ")})`
      );
    }
  }

  const search = filters.search?.trim();
  if (search) {
    values.push(`%${escapeLikePattern(search)}%`);
    const placeholder = `$${values.length}`;
    conditions.push(`(
      l.details ILIKE ${placeholder}
      OR actor.name ILIKE ${placeholder}
      OR target.name ILIKE ${placeholder}
      OR l.apartment_number::text ILIKE ${placeholder}
    )`);
  }

  if (filters.from) {
    values.push(filters.from);
    conditions.push(
      `l.timestamp >= ($${values.length}::date::timestamp AT TIME ZONE 'Europe/Madrid')`
    );
  }

  if (filters.to) {
    values.push(filters.to);
    conditions.push(
      `l.timestamp < (($${values.length}::date + 1)::timestamp AT TIME ZONE 'Europe/Madrid')`
    );
  }

  return {
    where: conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "",
    values,
  };
}

export function buildActivityListQuery(
  filters: ActivityQueryFilters,
  limit: number,
  offset: number
): { text: string; values: unknown[] } {
  const { where, values } = buildActivityWhere(filters);
  const limitIndex = values.length + 1;
  const offsetIndex = values.length + 2;
  return {
    text: `SELECT
             l.id,
             l.action,
             l.apartment_number,
             l.user_id,
             l.target_user_id,
             l.details,
             l.timestamp,
             actor.name AS actor_name,
             actor.role AS actor_role,
             target.name AS target_name
           ${ACTIVITY_FROM_SQL}
           ${where}
           ORDER BY l.timestamp DESC, l.id DESC
           LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
    values: [...values, limit, offset],
  };
}

export function buildActivityCountQuery(filters: ActivityQueryFilters): {
  text: string;
  values: unknown[];
} {
  const { where, values } = buildActivityWhere(filters);
  return {
    text: `SELECT count(*)::int AS count ${ACTIVITY_FROM_SQL} ${where}`,
    values,
  };
}

export function buildActivityFacetsQuery(filters: ActivityQueryFilters): {
  text: string;
  values: unknown[];
} {
  const baseFilters: ActivityQueryFilters = {
    apartmentNumber: filters.apartmentNumber,
    userId: filters.userId,
    search: filters.search,
    from: filters.from,
    to: filters.to,
  };
  const { where, values } = buildActivityWhere(baseFilters);
  const facetColumns = (
    ["booking", "user", "feedback", "block", "other"] as const
  )
    .map(
      (category) =>
        `count(*) FILTER (WHERE ${activityCategoryCondition(category)})::int AS ${category}`
    )
    .join(",\n             ");

  return {
    text: `SELECT
             count(*)::int AS "all",
             ${facetColumns}
           ${ACTIVITY_FROM_SQL}
           ${where}`,
    values,
  };
}

export type { ActivityFacets };
