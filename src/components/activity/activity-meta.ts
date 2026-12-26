import {
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarMinus,
  CalendarOff,
  CalendarPlus,
  CalendarX,
  History,
  MessageSquarePlus,
  MessageSquareText,
  MessageSquareX,
  UserCog,
  UserPlus,
  UserX,
  Users,
  type LucideIcon,
} from "lucide-react";
import type {
  ActivityCategory,
  ActivityKind,
} from "@/lib/activity-types";

export type VisibleActivityCategory = Exclude<ActivityCategory, "other">;

interface CategoryMeta {
  label: string;
  plural: string;
  Icon: LucideIcon;
  iconClass: string;
  dotClass: string;
}

export const CATEGORY_META: Record<ActivityCategory, CategoryMeta> = {
  booking: {
    label: "Reserva",
    plural: "Reservas",
    Icon: CalendarDays,
    iconClass:
      "bg-[var(--activity-booking-soft)] text-[var(--activity-booking-ink)]",
    dotClass: "bg-[var(--activity-booking-ink)]",
  },
  user: {
    label: "Usuario",
    plural: "Usuarios",
    Icon: Users,
    iconClass:
      "bg-[var(--activity-user-soft)] text-[var(--activity-user-ink)]",
    dotClass: "bg-[var(--activity-user-ink)]",
  },
  feedback: {
    label: "Feedback",
    plural: "Feedback",
    Icon: MessageSquareText,
    iconClass:
      "bg-[var(--activity-feedback-soft)] text-[var(--activity-feedback-ink)]",
    dotClass: "bg-[var(--activity-feedback-ink)]",
  },
  block: {
    label: "Bloqueo",
    plural: "Bloqueos",
    Icon: CalendarOff,
    iconClass:
      "bg-[var(--activity-block-soft)] text-[var(--activity-block-ink)]",
    dotClass: "bg-[var(--activity-block-ink)]",
  },
  other: {
    label: "Otro",
    plural: "Otros",
    Icon: History,
    iconClass:
      "bg-[var(--activity-other-soft)] text-[var(--activity-other-ink)]",
    dotClass: "bg-[var(--activity-other-ink)]",
  },
};

export const CATEGORY_FILTER_ORDER: VisibleActivityCategory[] = [
  "booking",
  "user",
  "feedback",
  "block",
];

export const KIND_META: Record<
  ActivityKind,
  { label: string; category: ActivityCategory; Icon: LucideIcon }
> = {
  booking_create: { label: "Nueva reserva", category: "booking", Icon: CalendarPlus },
  booking_update: { label: "Reserva modificada", category: "booking", Icon: CalendarClock },
  booking_delete: { label: "Reserva cancelada", category: "booking", Icon: CalendarX },
  booking_confirm: { label: "Reserva confirmada", category: "booking", Icon: CalendarCheck },
  user_create: { label: "Cuenta creada", category: "user", Icon: UserPlus },
  user_update: { label: "Cuenta actualizada", category: "user", Icon: UserCog },
  user_delete: { label: "Cuenta eliminada", category: "user", Icon: UserX },
  feedback_create: { label: "Feedback recibido", category: "feedback", Icon: MessageSquarePlus },
  feedback_update: { label: "Feedback actualizado", category: "feedback", Icon: MessageSquareText },
  feedback_delete: { label: "Feedback eliminado", category: "feedback", Icon: MessageSquareX },
  block_create: { label: "Fecha bloqueada", category: "block", Icon: CalendarOff },
  block_update: { label: "Bloqueo actualizado", category: "block", Icon: CalendarOff },
  block_delete: { label: "Bloqueo eliminado", category: "block", Icon: CalendarMinus },
  other: { label: "Otro movimiento", category: "other", Icon: History },
};

const ROLE_LABELS: Record<string, string> = {
  user: "Residente",
  admin: "Administrador",
  it_admin: "Admin IT",
  conserje: "Conserje",
};

export function actorRoleLabel(role: string | null): string | null {
  if (!role) return null;
  return ROLE_LABELS[role] ?? role;
}
