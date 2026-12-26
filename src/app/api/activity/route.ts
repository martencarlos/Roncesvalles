export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/auth-utils";
import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_KINDS,
} from "@/lib/activity-classification";
import {
  countActivityLogs,
  getActivityFacets,
  listActivityLogs,
  type ActivityLogFilters,
} from "@/lib/repositories/activity-logs";
import type {
  ActivityCategory,
  ActivityKind,
  ActivityResponse,
} from "@/lib/activity-types";

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_LIMIT = 20;

function isValidDateKey(value: string): boolean {
  if (!DATE_KEY.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function parsePositiveInteger(value: string | null): number | null {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function GET(req: NextRequest) {
  try {
    const currentUser = await authenticate();

    if (!currentUser) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const params = req.nextUrl.searchParams;
    const requestedPage = parsePositiveInteger(params.get("page")) ?? 1;
    const requestedLimit = parsePositiveInteger(params.get("limit"));
    const limit =
      requestedLimit && requestedLimit <= 100 ? requestedLimit : DEFAULT_LIMIT;
    const rawCategory = params.get("category");
    const rawKind = params.get("kind");
    const rawSearch = params.get("q")?.trim().slice(0, 100) ?? "";
    const rawFrom = params.get("from");
    const rawTo = params.get("to");
    const rawApartment = parsePositiveInteger(params.get("apartment"));
    const legacyAction = params.get("action");
    const userOnly = params.get("userOnly") === "true";

    const filters: ActivityLogFilters = {};

    // Residents can only ever query their own apartment's history.
    if (currentUser.role === "user") {
      if (currentUser.apartmentNumber !== undefined) {
        filters.apartmentNumber = currentUser.apartmentNumber;
      } else {
        filters.apartmentNumber = -1;
      }
    } else if (rawApartment && rawApartment >= 1 && rawApartment <= 48) {
      filters.apartmentNumber = rawApartment;
    }

    if (rawSearch) filters.search = rawSearch;
    if (rawFrom && isValidDateKey(rawFrom)) filters.from = rawFrom;
    if (rawTo && isValidDateKey(rawTo)) filters.to = rawTo;

    if (rawCategory && rawCategory !== "all") {
      if ((ACTIVITY_CATEGORIES as string[]).includes(rawCategory)) {
        filters.categories = [rawCategory as ActivityCategory];
      }
    }

    if (rawKind && rawKind !== "all") {
      if ((ACTIVITY_KINDS as string[]).includes(rawKind)) {
        filters.kinds = [rawKind as ActivityKind];
      }
    }

    // Backwards-compatible aliases for old bookmarks. They map to the precise
    // classifier so feedback/block events are never returned as bookings.
    if (!filters.categories && !filters.kinds && legacyAction) {
      if (legacyAction === "booking") {
        filters.categories = ["booking"];
      } else if (legacyAction === "user") {
        filters.categories = ["user"];
      } else if (legacyAction === "confirm") {
        filters.kinds = ["booking_confirm"];
      } else if (
        legacyAction === "create" ||
        legacyAction === "update" ||
        legacyAction === "delete"
      ) {
        filters.kinds = [`booking_${legacyAction}` as ActivityKind];
      } else if ((ACTIVITY_KINDS as string[]).includes(legacyAction)) {
        filters.kinds = [legacyAction as ActivityKind];
      }
    }

    if (userOnly && currentUser.role !== "user") {
      filters.userId = currentUser.id;
    }

    const [facets, matchingCount] = await Promise.all([
      getActivityFacets(filters),
      countActivityLogs(filters),
    ]);
    const totalPages = Math.max(1, Math.ceil(matchingCount / limit));
    const page = Math.min(requestedPage, totalPages);
    const offset = (page - 1) * limit;
    const logs = await listActivityLogs({ ...filters, limit, offset });

    const payload: ActivityResponse = {
      generatedAt: new Date().toISOString(),
      logs,
      page,
      limit,
      totalPages,
      totalCount: matchingCount,
      facets,
    };

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    console.error("GET /api/activity error:", error);
    return NextResponse.json(
      { error: "No se pudo cargar la actividad" },
      { status: 500 }
    );
  }
}
