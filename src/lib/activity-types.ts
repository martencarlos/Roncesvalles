import type { ActivityAction } from "@/models/ActivityLog";

export type ActivityCategory =
  | "booking"
  | "user"
  | "feedback"
  | "block"
  | "other";

export type ActivityKind =
  | "booking_create"
  | "booking_update"
  | "booking_delete"
  | "booking_confirm"
  | "user_create"
  | "user_update"
  | "user_delete"
  | "feedback_create"
  | "feedback_update"
  | "feedback_delete"
  | "block_create"
  | "block_update"
  | "block_delete"
  | "other";

export interface ActivityFacets {
  all: number;
  booking: number;
  user: number;
  feedback: number;
  block: number;
  other: number;
}

/**
 * Activity rows keep the legacy `action` enum in PostgreSQL. The more precise
 * `kind` and `category` are derived from the same action + stored detail text,
 * which also classifies historical events correctly.
 */
export interface ActivityLogEntry {
  _id: string;
  action: ActivityAction;
  kind: ActivityKind;
  category: ActivityCategory;
  apartmentNumber?: number;
  userId: string;
  targetUserId?: string;
  details: string;
  timestamp: string;
  actorName: string | null;
  actorRole: string | null;
  targetName: string | null;
}

export interface ActivityResponse {
  generatedAt: string;
  logs: ActivityLogEntry[];
  page: number;
  limit: number;
  totalPages: number;
  totalCount: number;
  facets: ActivityFacets;
}
