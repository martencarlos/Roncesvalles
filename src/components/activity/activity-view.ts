import {
  ACTIVITY_KINDS,
  ACTIVITY_KINDS_BY_CATEGORY,
} from "@/lib/activity-classification";
import type {
  ActivityCategory,
  ActivityKind,
} from "@/lib/activity-types";
import {
  CATEGORY_FILTER_ORDER,
  type VisibleActivityCategory,
} from "./activity-meta";
import { addActivityDays, isValidDayKey } from "./activity-display";

export const PAGE_LIMITS = [10, 20, 50] as const;
export type ActivityPageLimit = (typeof PAGE_LIMITS)[number];

export const ACTIVITY_PERIODS = [
  "all",
  "today",
  "7d",
  "30d",
  "month",
  "custom",
] as const;
export type ActivityPeriod = (typeof ACTIVITY_PERIODS)[number];

export const PERIOD_LABELS: Record<ActivityPeriod, string> = {
  all: "Cualquier fecha",
  today: "Hoy",
  "7d": "Últimos 7 días",
  "30d": "Últimos 30 días",
  month: "Este mes",
  custom: "Fechas personalizadas",
};

export interface ActivityViewState {
  q: string;
  category: "all" | VisibleActivityCategory;
  kind: "all" | ActivityKind;
  apartment: number | null;
  period: ActivityPeriod;
  from: string | null;
  to: string | null;
  page: number;
  limit: ActivityPageLimit;
}

export function parseActivityViewState(
  params: URLSearchParams,
  todayKey: string
): ActivityViewState {
  const rawCategory = params.get("category");
  const category = (CATEGORY_FILTER_ORDER as string[]).includes(rawCategory ?? "")
    ? (rawCategory as VisibleActivityCategory)
    : "all";

  let kind: "all" | ActivityKind = "all";
  const rawKind = params.get("kind");
  if (rawKind && (ACTIVITY_KINDS as string[]).includes(rawKind)) {
    const candidate = rawKind as ActivityKind;
    if (
      category === "all" ||
      ACTIVITY_KINDS_BY_CATEGORY[category as Exclude<ActivityCategory, "other">].includes(candidate)
    ) {
      kind = candidate;
    }
  }

  const rawPeriod = params.get("period");
  const period: ActivityPeriod = (ACTIVITY_PERIODS as readonly string[]).includes(
    rawPeriod ?? ""
  )
    ? (rawPeriod as ActivityPeriod)
    : "all";
  const customFrom = params.get("from");
  const customTo = params.get("to");
  const from =
    period === "custom" && isValidDayKey(customFrom)
      ? customFrom
      : period === "custom"
        ? addActivityDays(todayKey, -29)
        : null;
  const to =
    period === "custom" && isValidDayKey(customTo)
      ? customTo
      : period === "custom"
        ? todayKey
        : null;

  const rawApartment = Number(params.get("apartment"));
  const apartment =
    Number.isInteger(rawApartment) && rawApartment >= 1 && rawApartment <= 48
      ? rawApartment
      : null;
  const rawPage = Number(params.get("page"));
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const rawLimit = Number(params.get("limit"));
  const limit = (PAGE_LIMITS as readonly number[]).includes(rawLimit)
    ? (rawLimit as ActivityPageLimit)
    : 20;

  return {
    q: (params.get("q") ?? "").trim().slice(0, 100),
    category,
    kind,
    apartment,
    period,
    from,
    to,
    page,
    limit,
  };
}

export function getPeriodRange(
  state: ActivityViewState,
  todayKey: string
): { from?: string; to?: string } {
  switch (state.period) {
    case "today":
      return { from: todayKey, to: todayKey };
    case "7d":
      return { from: addActivityDays(todayKey, -6), to: todayKey };
    case "30d":
      return { from: addActivityDays(todayKey, -29), to: todayKey };
    case "month":
      return { from: `${todayKey.slice(0, 7)}-01`, to: todayKey };
    case "custom":
      return {
        ...(state.from ? { from: state.from } : {}),
        ...(state.to ? { to: state.to } : {}),
      };
    default:
      return {};
  }
}

export function buildActivityApiUrl(
  state: ActivityViewState,
  todayKey: string
): string {
  const params = new URLSearchParams();
  params.set("limit", String(state.limit));
  if (state.page > 1) params.set("page", String(state.page));
  if (state.q) params.set("q", state.q);
  if (state.category !== "all") params.set("category", state.category);
  if (state.kind !== "all") params.set("kind", state.kind);
  if (state.apartment !== null) params.set("apartment", String(state.apartment));
  const range = getPeriodRange(state, todayKey);
  if (range.from) params.set("from", range.from);
  if (range.to) params.set("to", range.to);
  return `/api/activity?${params.toString()}`;
}
