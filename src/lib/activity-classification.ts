import type {
  ActivityCategory,
  ActivityKind,
} from "./activity-types";

export const ACTIVITY_KINDS_BY_CATEGORY: Record<
  Exclude<ActivityCategory, "other">,
  ActivityKind[]
> = {
  booking: [
    "booking_create",
    "booking_update",
    "booking_delete",
    "booking_confirm",
  ],
  user: ["user_create", "user_update", "user_delete"],
  feedback: ["feedback_create", "feedback_update", "feedback_delete"],
  block: ["block_create", "block_update", "block_delete"],
};

export const ACTIVITY_KINDS: ActivityKind[] = [
  ...ACTIVITY_KINDS_BY_CATEGORY.booking,
  ...ACTIVITY_KINDS_BY_CATEGORY.user,
  ...ACTIVITY_KINDS_BY_CATEGORY.feedback,
  ...ACTIVITY_KINDS_BY_CATEGORY.block,
];

export const ACTIVITY_CATEGORIES: ActivityCategory[] = [
  "booking",
  "user",
  "feedback",
  "block",
  "other",
];

export function classifyActivity(
  action: string,
  details: string
): { kind: ActivityKind; category: ActivityCategory } {
  if (action === "user_create" || action === "user_update" || action === "user_delete") {
    return { kind: action, category: "user" };
  }

  if (action === "confirm") {
    return { kind: "booking_confirm", category: "booking" };
  }

  if (action === "create" || action === "update" || action === "delete") {
    const normalized = details.toLocaleLowerCase("es-ES");
    if (normalized.includes("feedback")) {
      return {
        kind: `feedback_${action}` as ActivityKind,
        category: "feedback",
      };
    }
    if (normalized.includes("bloqueo")) {
      return {
        kind: `block_${action}` as ActivityKind,
        category: "block",
      };
    }
    return {
      kind: `booking_${action}` as ActivityKind,
      category: "booking",
    };
  }

  return { kind: "other", category: "other" };
}
