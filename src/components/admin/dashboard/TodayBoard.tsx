import {
  BellOff,
  CalendarOff,
  CookingPot,
  Flame,
  MoonStar,
  SunMedium,
  UsersRound,
} from "lucide-react";
import type {
  DashboardDay,
  DashboardMeal,
  DashboardService,
} from "@/lib/dashboard-types";
import { formatNumber } from "./dashboard-format";

const SERVICE_COPY: Record<
  DashboardMeal,
  {
    label: string;
    accent: string;
    tableActive: string;
    Icon: typeof SunMedium;
  }
> = {
  lunch: {
    label: "Comida",
    accent: "text-[var(--dash-lunch-bright)]",
    tableActive:
      "bg-[var(--dash-lunch-bright)] text-[#173329] shadow-[0_2px_8px_rgba(0,0,0,0.12)]",
    Icon: SunMedium,
  },
  dinner: {
    label: "Cena",
    accent: "text-[var(--dash-dinner-bright)]",
    tableActive:
      "bg-[var(--dash-dinner-bright)] text-[#102f3c] shadow-[0_2px_8px_rgba(0,0,0,0.12)]",
    Icon: MoonStar,
  },
};

const TABLE_NUMBERS = [1, 2, 3, 4, 5, 6];

function plural(count: number, singular: string, pluralForm: string) {
  return `${formatNumber(count)} ${count === 1 ? singular : pluralForm}`;
}

function ServiceColumn({
  service,
  className = "",
}: {
  service: DashboardService;
  className?: string;
}) {
  const copy = SERVICE_COPY[service.mealType];
  const { Icon } = copy;
  const reserved = new Set(service.tables);
  const tableLabel =
    service.tables.length === 0
      ? "Ninguna mesa reservada de 6"
      : `Mesas reservadas: ${service.tables.join(", ")} de 6`;
  const operations = [
    ...(service.fire > 0
      ? [
          {
            key: "fire",
            label: service.fire > 1 ? `Fuego ×${service.fire}` : "Fuego",
            Icon: Flame,
            tone: "text-[var(--dash-lunch-bright)]",
          },
        ]
      : []),
    ...(service.oven > 0
      ? [
          {
            key: "oven",
            label: service.oven > 1 ? `Horno ×${service.oven}` : "Horno",
            Icon: CookingPot,
            tone: "text-[var(--dash-dinner-bright)]",
          },
        ]
      : []),
    ...(service.withoutCleaningService > 0
      ? [
          {
            key: "cleaning",
            label:
              service.withoutCleaningService > 1
                ? `Sin conserje ×${service.withoutCleaningService}`
                : "Sin conserje",
            Icon: BellOff,
            tone: "text-[#e7e4d5]",
          },
        ]
      : []),
  ];

  return (
    <div className={`flex h-full min-w-0 flex-col ${className}`}>
      <div className="flex items-center gap-2">
        <Icon aria-hidden="true" className={`size-[1.15rem] ${copy.accent}`} />
        <h3 className={`text-base font-medium sm:text-[1.05rem] ${copy.accent}`}>
          {copy.label}
        </h3>
      </div>

      {service.blockedReason ? (
        <div className="mt-4">
          <div className="flex items-start gap-2.5 rounded-2xl border border-white/12 bg-white/[0.06] p-3.5">
            <CalendarOff
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-[#f1d9a8]"
            />
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#fbf8ef]">
                {service.blockedReason}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#c5d8ce]">
                Servicio bloqueado por junta.
              </p>
            </div>
          </div>
          {service.bookings > 0 ? (
            <p className="mt-3 text-xs text-[#c5d8ce]">
              Hay {plural(service.bookings, "reserva registrada", "reservas registradas")} en este turno.
            </p>
          ) : null}
        </div>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap items-end gap-x-2 gap-y-1">
            <span className="text-[2.65rem] font-medium leading-[0.95] tracking-[-0.045em] text-[var(--dash-hero-ink)] sm:text-[3.25rem]">
              {formatNumber(service.diners)}
            </span>
            <span className="pb-1 text-[13px] text-[var(--dash-hero-muted)] sm:pb-1.5 sm:text-sm">
              {service.diners === 1 ? "comensal" : "comensales"}
            </span>
          </div>

          <p className="mt-2.5 text-[13px] leading-snug text-[#dbe7e0] sm:text-sm">
            {service.bookings === 0
              ? "Sin reservas para este servicio."
              : [
                  plural(service.bookings, "reserva", "reservas"),
                  service.pending > 0
                    ? `${service.pending} ${service.pending === 1 ? "pendiente" : "pendientes"}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
          </p>

          <div className="mt-auto pt-5">
            <div className="mb-2 flex items-center justify-between gap-2 text-[11px] font-medium text-[var(--dash-hero-muted)] sm:text-xs">
              <span>Mesas reservadas</span>
              <span className="text-[#f4f1e5]">
                {service.tables.length} <span className="font-normal text-[#b8cfc4]">de 6</span>
              </span>
            </div>
            <div
              role="img"
              aria-label={tableLabel}
              className="grid grid-cols-6 gap-1 sm:gap-1.5"
            >
              {TABLE_NUMBERS.map((table) => (
                <span
                  key={table}
                  aria-hidden="true"
                  className={`flex h-7 items-center justify-center rounded-lg text-[11px] font-semibold tabular-nums transition-colors duration-200 sm:h-8 sm:text-xs ${
                    reserved.has(table)
                      ? copy.tableActive
                      : "border border-white/15 bg-white/[0.035] text-[#bdd2c8]"
                  }`}
                >
                  {table}
                </span>
              ))}
            </div>
          </div>

          {operations.length > 0 ? (
            <ul
              aria-label={`Detalles operativos de ${copy.label.toLowerCase()}`}
              className="mt-4 flex flex-wrap gap-1.5"
            >
              {operations.map((item) => (
                <li
                  key={item.key}
                  className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.07] px-2 py-1 text-[11px] font-medium leading-none text-[#f1eee2]"
                >
                  <item.Icon
                    aria-hidden="true"
                    className={`size-3 ${item.tone}`}
                  />
                  {item.label}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </div>
  );
}

export default function TodayBoard({ today }: { today: DashboardDay }) {
  const services = [today.services.lunch, today.services.dinner];
  const diners = services.reduce((sum, service) => sum + service.diners, 0);
  const bookings = services.reduce((sum, service) => sum + service.bookings, 0);

  return (
    <section
      aria-labelledby="today-title"
      className="dash-today relative isolate flex h-full flex-col overflow-hidden rounded-[1.75rem] p-5 sm:p-7 lg:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="today-title"
            className="text-[1.5rem] font-medium leading-tight tracking-[-0.025em] text-[var(--dash-hero-ink)] sm:text-[1.75rem]"
          >
            Hoy en Roncesvalles
          </h2>
          <p className="mt-1.5 text-[13px] text-[var(--dash-hero-muted)] sm:text-sm">
            {bookings === 0
              ? "La casa está tranquila por ahora."
              : `${plural(bookings, "reserva activa", "reservas activas")} para hoy.`}
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-[#e8efe9] sm:text-[13px]">
          <UsersRound
            aria-hidden="true"
            className="size-4 text-[var(--dash-lunch-bright)]"
          />
          {plural(diners, "comensal esperado", "comensales esperados")}
        </div>
      </div>

      <div className="mt-6 grid flex-1 grid-cols-2 gap-x-4 border-t border-white/10 pt-6 sm:gap-x-7 lg:mt-8 lg:pt-7">
        {services.map((service, index) => (
          <ServiceColumn
            key={service.mealType}
            service={service}
            className={
              index === 1 ? "border-l border-white/10 pl-4 sm:pl-7" : ""
            }
          />
        ))}
      </div>
    </section>
  );
}
