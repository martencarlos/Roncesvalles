import {
  Armchair,
  Building2,
  CalendarRange,
  Minus,
  TrendingDown,
  TrendingUp,
  UsersRound,
} from "lucide-react";
import type { DashboardSnapshot } from "@/lib/dashboard-types";
import { formatDecimal, formatNumber, formatPercentage } from "./dashboard-format";

interface PulseRibbonProps {
  week: DashboardSnapshot["week"];
  community: DashboardSnapshot["community"];
}

export default function PulseRibbon({ week, community }: PulseRibbonProps) {
  const change = week.changePercent;
  const averageDiners =
    week.bookings > 0 ? week.diners / week.bookings : null;
  const averageDinersLabel =
    averageDiners === null ? null : formatDecimal(averageDiners);
  const occupancy = week.occupancyPercent;
  const activeCount = community.activeApartments.length;
  const registeredCount = community.registeredApartments.length;
  const newResidents = community.newResidentsThisMonth;
  const TrendIcon =
    change === null || change === 0
      ? Minus
      : change > 0
        ? TrendingUp
        : TrendingDown;
  const trendTone =
    change === null || change === 0
      ? "text-muted-foreground"
      : change > 0
        ? "text-[var(--dash-positive)]"
        : "text-[var(--dash-negative)]";

  return (
    <section aria-label="Pulso de la comunidad">
      <dl className="dash-panel grid overflow-hidden rounded-[1.75rem] sm:grid-cols-2 xl:grid-cols-4">
        <div className="border-b border-border/70 p-5 sm:border-r sm:p-6 xl:border-b-0">
          <dt className="flex items-center gap-2 text-[13px] font-medium leading-snug text-muted-foreground">
            <CalendarRange aria-hidden="true" className="size-4 shrink-0 text-primary" />
            Reservas · próximos 7 días
          </dt>
          <dd className="mt-2.5">
            <span className="block text-[2rem] font-semibold leading-none tracking-[-0.04em] text-foreground sm:text-[2.15rem]">
              {formatNumber(week.bookings)}
            </span>
            <span className="mt-3 flex items-start gap-1.5 text-[13px] leading-snug text-muted-foreground">
              <TrendIcon
                aria-hidden="true"
                className={`mt-px size-3.5 shrink-0 ${trendTone}`}
              />
              {change === null ? (
                <span>
                  {week.bookings === 0
                    ? "Sin actividad en ambos periodos"
                    : "Sin comparativa del periodo anterior"}
                </span>
              ) : change === 0 ? (
                <span>Igual que los 7 días anteriores</span>
              ) : (
                <span>
                  <span className={`font-semibold ${trendTone}`}>
                    {change > 0 ? "+" : "−"}
                    {formatPercentage(Math.abs(change))}
                  </span>{" "}
                  frente a los 7 días anteriores
                </span>
              )}
            </span>
          </dd>
        </div>

        <div className="border-b border-border/70 p-5 sm:p-6 xl:border-r xl:border-b-0">
          <dt className="flex items-center gap-2 text-[13px] font-medium leading-snug text-muted-foreground">
            <UsersRound aria-hidden="true" className="size-4 shrink-0 text-primary" />
            Comensales · próximos 7 días
          </dt>
          <dd className="mt-2.5">
            <span className="block text-[2rem] font-semibold leading-none tracking-[-0.04em] text-foreground sm:text-[2.15rem]">
              {formatNumber(week.diners)}
            </span>
            <span className="mt-3 block text-[13px] leading-snug text-muted-foreground">
              {averageDinersLabel === null ? (
                "Aún no hay reservas que promediar"
              ) : (
                <>
                  <span className="font-medium text-foreground">
                    {averageDinersLabel}
                  </span>{" "}
                  {averageDinersLabel === "1"
                    ? "comensal de media por reserva"
                    : "comensales de media por reserva"}
                </>
              )}
            </span>
          </dd>
        </div>

        <div className="border-b border-border/70 p-5 sm:border-r sm:border-b-0 sm:p-6">
          <dt className="flex items-center gap-2 text-[13px] font-medium leading-snug text-muted-foreground">
            <Armchair aria-hidden="true" className="size-4 shrink-0 text-primary" />
            Ocupación de mesas · 7 días
          </dt>
          <dd className="mt-2.5">
            <span className="block text-[2rem] font-semibold leading-none tracking-[-0.04em] text-foreground sm:text-[2.15rem]">
              {occupancy === null ? "—" : formatNumber(occupancy)}
              {occupancy !== null ? (
                <span className="ml-1 text-[1.05rem] font-medium tracking-normal text-muted-foreground">
                  %
                </span>
              ) : null}
            </span>
            {occupancy !== null ? (
              <span
                aria-hidden="true"
                className="mt-3 block h-1.5 overflow-hidden rounded-full bg-primary/12"
              >
                <span
                  className="dash-occupancy-fill block h-full rounded-full bg-primary"
                  style={{ width: `${Math.min(Math.max(occupancy, 0), 100)}%` }}
                />
              </span>
            ) : null}
            <span
              className={`${occupancy !== null ? "mt-2.5" : "mt-3"} block text-[13px] leading-snug text-muted-foreground`}
            >
              {occupancy === null ? (
                "Todos los servicios están bloqueados"
              ) : (
                <>
                  <span className="font-medium text-foreground">
                    {formatNumber(week.reservedTables)}
                  </span>{" "}
                  de {formatNumber(week.availableTables)} mesas reservadas
                </>
              )}
            </span>
          </dd>
        </div>

        <div className="p-5 sm:p-6">
          <dt className="flex items-center gap-2 text-[13px] font-medium leading-snug text-muted-foreground">
            <Building2 aria-hidden="true" className="size-4 shrink-0 text-primary" />
            Comunidad · últimos 30 días
          </dt>
          <dd className="mt-2.5">
            <span className="flex flex-wrap items-baseline gap-x-1.5">
              <span className="text-[2rem] font-semibold leading-none tracking-[-0.04em] text-foreground sm:text-[2.15rem]">
                {formatNumber(activeCount)}
              </span>
              <span className="text-[13px] text-muted-foreground">
                de {formatNumber(registeredCount)}{" "}
                {registeredCount === 1 ? "apartamento" : "apartamentos"}
              </span>
            </span>
            <span className="mt-3 block text-[13px] leading-snug text-muted-foreground">
              {newResidents > 0 ? (
                <>
                  <span className="font-semibold text-[var(--dash-positive)]">
                    +{formatNumber(newResidents)}
                  </span>{" "}
                  {newResidents === 1 ? "alta nueva este mes" : "altas nuevas este mes"}
                </>
              ) : (
                "Sin altas nuevas este mes"
              )}
            </span>
          </dd>
        </div>
      </dl>
    </section>
  );
}
