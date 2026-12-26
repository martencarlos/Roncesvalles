import type { CSSProperties } from "react";
import { Building2, UserPlus } from "lucide-react";
import type { DashboardCommunity } from "@/lib/dashboard-types";
import { getApartmentLabel } from "@/lib/utils";
import { formatNumber } from "./dashboard-format";

export default function CommunityWidget({
  community,
}: {
  community: DashboardCommunity;
}) {
  const {
    registeredApartments,
    activeApartments,
    newResidentsThisMonth,
    topApartments,
  } = community;
  const activeSet = new Set(activeApartments);
  const top = topApartments.slice(0, 4);
  const maxBookings = Math.max(1, ...top.map((item) => item.bookings));
  const inactiveApartments = registeredApartments.filter(
    (apartment) => !activeSet.has(apartment)
  );

  return (
    <section
      aria-labelledby="community-title"
      className="dash-community flex h-full flex-col rounded-[1.75rem] p-5 sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2
            id="community-title"
            className="text-[1.15rem] font-semibold leading-tight tracking-[-0.02em]"
          >
            La comunidad
          </h2>
          <p className="mt-1.5 text-[13px] leading-snug text-muted-foreground">
            Apartamentos con reservas en los últimos 30 días.
          </p>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium leading-none ${
            newResidentsThisMonth > 0
              ? "border-primary/20 bg-primary/10 text-[var(--dash-accent-ink)]"
              : "border-border bg-card/60 text-muted-foreground"
          }`}
        >
          <UserPlus aria-hidden="true" className="size-3" />
          {newResidentsThisMonth > 0
            ? `+${formatNumber(newResidentsThisMonth)} ${newResidentsThisMonth === 1 ? "alta" : "altas"} este mes`
            : "Sin altas este mes"}
        </span>
      </div>

      {registeredApartments.length > 0 ? (
        <>
          <div className="mt-5">
            <div
              aria-hidden="true"
              className="grid grid-cols-8 gap-1.5 sm:gap-2"
            >
              {registeredApartments.map((apartment) => {
                const isActive = activeSet.has(apartment);
                return (
                  <span
                    key={apartment}
                    title={`Apto. ${getApartmentLabel(apartment)}: ${
                      isActive ? "con actividad" : "sin actividad"
                    }`}
                    className={`flex aspect-square items-center justify-center rounded-[0.65rem] text-xs font-semibold tabular-nums ${
                      isActive
                        ? "bg-primary text-primary-foreground shadow-[0_2px_6px_rgba(13,55,46,0.16)]"
                        : "border border-border/80 bg-card/55 text-muted-foreground"
                    }`}
                  >
                    {apartment}
                  </span>
                );
              })}
            </div>
            <p className="sr-only">
              Apartamentos con actividad:{" "}
              {activeApartments.length > 0
                ? activeApartments.map((apartment) => getApartmentLabel(apartment)).join(", ")
                : "ninguno"}
              . Sin actividad:{" "}
              {inactiveApartments.length > 0
                ? inactiveApartments
                    .map((apartment) => getApartmentLabel(apartment))
                    .join(", ")
                : "ninguno"}
              .
            </p>
            <div
              aria-hidden="true"
              className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-medium text-muted-foreground"
            >
              <span className="inline-flex items-center gap-1.5">
                <span className="size-3 rounded-[0.3rem] bg-primary" />
                Con actividad
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-3 rounded-[0.3rem] border border-border bg-card/55" />
                Sin actividad
              </span>
              <span className="ml-auto tabular-nums">
                {formatNumber(activeApartments.length)} de{" "}
                {formatNumber(registeredApartments.length)} activos
              </span>
            </div>
          </div>
        </>
      ) : (
        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-dashed border-border bg-card/45 p-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <Building2 aria-hidden="true" className="size-4" />
          </span>
          <div>
            <p className="text-sm font-medium">Aún no hay residentes registrados</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              Los apartamentos aparecerán aquí en cuanto se den de alta.
            </p>
          </div>
        </div>
      )}

      <div className="mt-5 border-t border-primary/10 pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3 className="text-sm font-semibold tracking-[-0.01em]">
            Con más reservas
          </h3>
          <span className="text-xs text-muted-foreground">Últimos 12 meses</span>
        </div>

        {top.length > 0 ? (
          <ol className="mt-3.5 space-y-3">
            {top.map((item, index) => {
              const fill = Math.max(
                4,
                Math.round((item.bookings / maxBookings) * 100)
              );
              return (
                <li
                  key={item.apartmentNumber}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 text-[13px]"
                >
                  <span className="min-w-[2.2rem] font-semibold tabular-nums text-foreground">
                    #{getApartmentLabel(item.apartmentNumber)}
                  </span>
                  <span
                    aria-hidden="true"
                    className="h-1.5 overflow-hidden rounded-full bg-primary/10"
                  >
                    <span
                      className="dash-rank-bar block h-full rounded-full bg-primary"
                      style={
                        {
                          width: `${fill}%`,
                          "--dash-rank-delay": `${index * 70}ms`,
                        } as CSSProperties
                      }
                    />
                  </span>
                  <span className="whitespace-nowrap text-right text-xs text-muted-foreground">
                    <strong className="font-semibold text-foreground">
                      {formatNumber(item.bookings)}
                    </strong>{" "}
                    {item.bookings === 1 ? "reserva" : "reservas"}
                  </span>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="mt-2.5 text-[13px] leading-relaxed text-muted-foreground">
            Todavía no hay reservas en este periodo.
          </p>
        )}
      </div>
    </section>
  );
}
