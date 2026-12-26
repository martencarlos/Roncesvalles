import Link from "next/link";
import {
  BellOff,
  CalendarPlus,
  CheckCircle2,
  CookingPot,
  Flame,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  DashboardBooking,
  DashboardMeal,
} from "@/lib/dashboard-types";
import { getApartmentLabel } from "@/lib/utils";
import {
  formatDayNumber,
  formatNumber,
  formatShortMonth,
  formatWeekdayShort,
} from "./dashboard-format";

const MEAL_CLASS: Record<DashboardMeal, string> = {
  lunch:
    "bg-[var(--dash-lunch-soft)] text-[var(--dash-lunch-ink)]",
  dinner:
    "bg-[var(--dash-dinner-soft)] text-[var(--dash-dinner-ink)]",
};

function UpcomingRow({ booking }: { booking: DashboardBooking }) {
  const flags = [
    ...(booking.fire
      ? [{ key: "fire", label: "Fuego", Icon: Flame, tone: "text-[var(--dash-lunch-mark)]" }]
      : []),
    ...(booking.oven
      ? [{ key: "oven", label: "Horno", Icon: CookingPot, tone: "text-[var(--dash-dinner-mark)]" }]
      : []),
    ...(booking.withoutCleaningService
      ? [
          {
            key: "cleaning",
            label: "Sin conserje",
            Icon: BellOff,
            tone: "text-muted-foreground",
          },
        ]
      : []),
  ];

  return (
    <li className="flex gap-3.5 py-3 first:pt-1 last:pb-0 sm:gap-4">
      <div
        className="flex w-10 shrink-0 flex-col items-center pt-0.5 text-center"
        aria-hidden="true"
      >
        <span className="text-[10px] font-semibold tracking-[0.08em] text-muted-foreground">
          {formatWeekdayShort(booking.dateKey)}
        </span>
        <span className="text-[1.55rem] font-semibold leading-[1.15] tracking-[-0.035em] text-foreground">
          {formatDayNumber(booking.dateKey)}
        </span>
        <span className="text-[10px] font-semibold tracking-[0.06em] text-muted-foreground">
          {formatShortMonth(booking.dateKey)}
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-[0.95rem] font-semibold leading-tight tracking-[-0.01em]">
            Apto. {getApartmentLabel(booking.apartmentNumber)}
          </p>
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold leading-none ${MEAL_CLASS[booking.mealType]}`}
          >
            {booking.mealType === "lunch" ? "Comida" : "Cena"}
          </span>
          {booking.status === "completed" ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--dash-positive)]">
              <CheckCircle2 aria-hidden="true" className="size-3" />
              Completada
            </span>
          ) : null}
        </div>

        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
          <span className="sr-only">Fecha: {booking.dateKey}. </span>
          {formatNumber(booking.numberOfPeople)}{" "}
          {booking.numberOfPeople === 1 ? "persona" : "personas"} ·{" "}
          {booking.tables.length === 1 ? "Mesa" : "Mesas"}{" "}
          <span className="font-medium text-foreground">
            {booking.tables.join(", ")}
          </span>
        </p>

        {flags.length > 0 ? (
          <ul aria-label="Detalles operativos" className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
            {flags.map((flag) => (
              <li
                key={flag.key}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground"
              >
                <flag.Icon
                  aria-hidden="true"
                  className={`size-3.5 ${flag.tone}`}
                />
                {flag.label}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </li>
  );
}

interface UpcomingReservationsProps {
  upcoming: DashboardBooking[];
  total: number;
  pending: number;
}

export default function UpcomingReservations({
  upcoming,
  total,
  pending,
}: UpcomingReservationsProps) {
  const visible = upcoming.slice(0, 4);
  const remaining = Math.max(total - visible.length, 0);

  return (
    <section
      aria-labelledby="upcoming-title"
      className="dash-panel flex h-full flex-col rounded-[1.75rem] p-5 sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="upcoming-title"
            className="text-[1.15rem] font-semibold leading-tight tracking-[-0.02em]"
          >
            Próximas reservas
          </h2>
          <p className="mt-1.5 text-[13px] leading-snug text-muted-foreground">
            {total === 0
              ? "Nada apuntado por ahora."
              : `${formatNumber(total)} ${total === 1 ? "reserva" : "reservas"} en la agenda${
                  pending > 0
                    ? ` · ${formatNumber(pending)} ${pending === 1 ? "pendiente" : "pendientes"}`
                    : ""
                }.`}
          </p>
        </div>
        {total > 0 ? (
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="-mr-2 -mt-1.5 shrink-0 text-[var(--dash-accent-ink)]"
          >
            <Link href="/admin/bookings">
              Ver todas
              <span className="sr-only"> las reservas</span>
            </Link>
          </Button>
        ) : null}
      </div>

      {visible.length > 0 ? (
        <>
          <ol className="mt-4 flex-1 divide-y divide-border/75">
            {visible.map((booking) => (
              <UpcomingRow key={booking.id} booking={booking} />
            ))}
          </ol>
          {remaining > 0 ? (
            <p className="mt-4 border-t border-border/75 pt-3 text-xs text-muted-foreground">
              Hay {formatNumber(remaining)}{" "}
              {remaining === 1 ? "reserva más" : "reservas más"} en la agenda.
            </p>
          ) : null}
        </>
      ) : (
        <div className="flex flex-1 flex-col items-start justify-center py-5">
          <span className="grid size-11 place-items-center rounded-2xl bg-primary/10 text-primary">
            <CalendarPlus aria-hidden="true" className="size-5" />
          </span>
          <p className="mt-3.5 text-[15px] font-semibold tracking-[-0.01em]">
            La agenda está despejada
          </p>
          <p className="mt-1 max-w-[28ch] text-[13px] leading-relaxed text-muted-foreground">
            Cuando alguien reserve, la próxima cita aparecerá aquí.
          </p>
          <Button asChild variant="secondary" size="sm" className="mt-4">
            <Link href="/admin/bookings">Abrir reservas</Link>
          </Button>
        </div>
      )}
    </section>
  );
}
