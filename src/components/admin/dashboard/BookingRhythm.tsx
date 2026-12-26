"use client";

import { useId, useState } from "react";
import { ChevronDown, TrendingUp } from "lucide-react";
import type {
  DashboardMeal,
  DashboardMonthlyPoint,
} from "@/lib/dashboard-types";
import {
  formatLongMonth,
  formatNumber,
  formatPercentage,
} from "./dashboard-format";

const PLOT_TOP = 7;
const PLOT_BOTTOM = 94;
const MONTH_SHORT = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];

interface RhythmProps {
  monthly: DashboardMonthlyPoint[];
  serviceMix: Record<DashboardMeal, number>;
}

function shortMonthLabel(monthKey: string): string {
  return MONTH_SHORT[Number(monthKey.split("-")[1]) - 1] ?? "";
}

function smoothLine(points: { x: number; y: number }[]): string {
  if (points.length === 0) return "";
  return points.reduce((path, point, index) => {
    if (index === 0) return `M ${point.x} ${point.y}`;
    const previous = points[index - 1];
    const middle = (previous.x + point.x) / 2;
    return `${path} C ${middle} ${previous.y}, ${middle} ${point.y}, ${point.x} ${point.y}`;
  }, "");
}

export default function BookingRhythm({ monthly, serviceMix }: RhythmProps) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const gradientId = `dash-area-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const activeIndex = hoverIndex ?? focusIndex;
  const activePoint =
    activeIndex !== null && monthly[activeIndex] ? monthly[activeIndex] : null;

  const total = monthly.reduce((sum, month) => sum + month.count, 0);
  const maxCount = Math.max(0, ...monthly.map((month) => month.count));
  const axisStep = Math.max(1, Math.ceil(maxCount / 4));
  const axisMax = axisStep * 4;
  const ticks = [axisMax, axisMax / 2, 0];
  const points = monthly.map((month, index) => ({
    x: monthly.length > 0 ? ((index + 0.5) / monthly.length) * 100 : 50,
    y: PLOT_BOTTOM - (month.count / axisMax) * (PLOT_BOTTOM - PLOT_TOP),
  }));
  const linePath = smoothLine(points);
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x} ${PLOT_BOTTOM} L ${points[0].x} ${PLOT_BOTTOM} Z`
      : "";

  const mixTotal = serviceMix.lunch + serviceMix.dinner;
  const lunchPercent = mixTotal > 0 ? (serviceMix.lunch / mixTotal) * 100 : 0;
  const dinnerPercent = mixTotal > 0 ? 100 - lunchPercent : 0;

  return (
    <section
      aria-labelledby="rhythm-title"
      className="dash-panel h-full rounded-[1.75rem] p-5 sm:p-6 lg:p-7"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="rhythm-title"
            className="text-[1.15rem] font-semibold leading-tight tracking-[-0.02em]"
          >
            Ritmo de la comunidad
          </h2>
          <p className="mt-1.5 text-[13px] leading-snug text-muted-foreground">
            Reservas no canceladas por mes · últimos 12 meses
          </p>
        </div>
        <div className="inline-flex items-baseline gap-2 rounded-full border border-border/80 bg-secondary/70 px-3.5 py-1.5">
          <span className="text-xs text-muted-foreground">
            {activePoint ? formatLongMonth(activePoint.monthKey) : "Total · 12 meses"}
          </span>
          <span className="whitespace-nowrap text-[13px] font-semibold text-foreground">
            {formatNumber(activePoint ? activePoint.count : total)}{" "}
            {(activePoint ? activePoint.count : total) === 1 ? "reserva" : "reservas"}
          </span>
        </div>
      </div>

      <div className="mt-6 flex gap-2.5">
        <div
          aria-hidden="true"
          className="relative h-[216px] w-6 shrink-0 sm:h-[236px]"
        >
          {ticks.map((tick) => {
            const y = PLOT_BOTTOM - (tick / axisMax) * (PLOT_BOTTOM - PLOT_TOP);
            return (
              <span
                key={tick}
                className="absolute right-0 -translate-y-1/2 text-[11px] leading-none tabular-nums text-muted-foreground"
                style={{ top: `${y}%` }}
              >
                {formatNumber(tick)}
              </span>
            );
          })}
        </div>

        <div className="min-w-0 flex-1">
          <div className="relative h-[216px] sm:h-[236px]">
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="absolute inset-0 h-full w-full overflow-visible"
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="var(--primary)" stopOpacity="0.2" />
                  <stop offset="1" stopColor="var(--primary)" stopOpacity="0.015" />
                </linearGradient>
              </defs>
              {ticks.map((tick, index) => {
                const y =
                  PLOT_BOTTOM - (tick / axisMax) * (PLOT_BOTTOM - PLOT_TOP);
                return (
                  <line
                    key={tick}
                    x1="0"
                    x2="100"
                    y1={y}
                    y2={y}
                    stroke="var(--border)"
                    strokeWidth="1"
                    strokeDasharray={index === ticks.length - 1 ? undefined : "2 5"}
                    vectorEffect="non-scaling-stroke"
                  />
                );
              })}
              {areaPath ? (
                <path
                  d={areaPath}
                  fill={`url(#${gradientId})`}
                  className="dash-chart-area"
                />
              ) : null}
              {linePath ? (
                <path
                  d={linePath}
                  fill="none"
                  stroke="var(--primary)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  pathLength="1"
                  className="dash-chart-line"
                />
              ) : null}
              {activeIndex !== null && points[activeIndex] ? (
                <line
                  x1={points[activeIndex].x}
                  x2={points[activeIndex].x}
                  y1={PLOT_TOP}
                  y2={PLOT_BOTTOM}
                  stroke="var(--primary)"
                  strokeOpacity="0.22"
                  strokeWidth="1"
                  strokeDasharray="2 4"
                  vectorEffect="non-scaling-stroke"
                />
              ) : null}
            </svg>

            {monthly.map((month, index) => {
              const point = points[index];
              const isActive = activeIndex === index;
              return (
                <button
                  key={month.monthKey}
                  type="button"
                  aria-label={`${formatLongMonth(month.monthKey)}: ${formatNumber(month.count)} ${month.count === 1 ? "reserva" : "reservas"}`}
                  className="group absolute hidden size-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring sm:grid lg:size-11"
                  style={{ left: `${point.x}%`, top: `${point.y}%` }}
                  onMouseEnter={() => setHoverIndex(index)}
                  onMouseLeave={() => setHoverIndex(null)}
                  onFocus={() => setFocusIndex(index)}
                  onBlur={() =>
                    setFocusIndex((current) => (current === index ? null : current))
                  }
                  onClick={() => setFocusIndex(index)}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none block rounded-full transition-[transform,background-color,box-shadow] duration-200 ease-out ${
                      isActive
                        ? "size-3 bg-primary shadow-[0_0_0_4px_var(--dash-chart-ring)]"
                        : "size-2 bg-card shadow-[0_0_0_2px_var(--primary)] group-hover:scale-125"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <div
            aria-hidden="true"
            className="mt-2.5 grid grid-cols-12"
          >
            {monthly.map((month, index) => (
              <span
                key={month.monthKey}
                className={`text-center text-[11px] leading-none ${
                  index === monthly.length - 1
                    ? "font-semibold text-foreground"
                    : "text-muted-foreground"
                } ${
                  index % 2 === 1 && index !== monthly.length - 1
                    ? "invisible sm:visible"
                    : ""
                }`}
              >
                {shortMonthLabel(month.monthKey)}
              </span>
            ))}
          </div>

          <div className="mt-4 sm:hidden">
            <label htmlFor={`${gradientId}-month`} className="sr-only">
              Consultar reservas por mes
            </label>
            <select
              id={`${gradientId}-month`}
              value={focusIndex === null ? "" : String(focusIndex)}
              onChange={(event) =>
                setFocusIndex(event.target.value === "" ? null : Number(event.target.value))
              }
              className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm font-medium text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
            >
              <option value="">Resumen de 12 meses</option>
              {monthly.map((month, index) => (
                <option key={month.monthKey} value={index}>
                  {formatLongMonth(month.monthKey)} · {formatNumber(month.count)}{" "}
                  {month.count === 1 ? "reserva" : "reservas"}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="mt-5 border-t border-border/75 pt-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3 className="text-sm font-semibold tracking-[-0.01em]">
            Comida o cena
          </h3>
          <span className="text-xs text-muted-foreground">
            Reparto en los últimos 12 meses
          </span>
        </div>

        {mixTotal > 0 ? (
          <>
            <div
              role="img"
              aria-label={`Comida: ${formatNumber(serviceMix.lunch)} reservas, ${formatPercentage(lunchPercent)}. Cena: ${formatNumber(serviceMix.dinner)} reservas, ${formatPercentage(dinnerPercent)}.`}
              className="mt-3 flex h-2 overflow-hidden rounded-full bg-muted"
            >
              {serviceMix.lunch > 0 ? (
                <span
                  aria-hidden="true"
                  className="h-full bg-[var(--dash-lunch-mark)]"
                  style={{ width: `${lunchPercent}%` }}
                />
              ) : null}
              {serviceMix.dinner > 0 ? (
                <span
                  aria-hidden="true"
                  className="h-full bg-[var(--dash-dinner-mark)]"
                  style={{ width: `${dinnerPercent}%` }}
                />
              ) : null}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-[13px]">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full bg-[var(--dash-lunch-mark)]"
                />
                Comida
                <strong className="font-semibold text-foreground">
                  {formatNumber(serviceMix.lunch)}
                </strong>
                <span className="text-muted-foreground">
                  {formatPercentage(lunchPercent)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full bg-[var(--dash-dinner-mark)]"
                />
                Cena
                <strong className="font-semibold text-foreground">
                  {formatNumber(serviceMix.dinner)}
                </strong>
                <span className="text-muted-foreground">
                  {formatPercentage(dinnerPercent)}
                </span>
              </span>
            </div>
          </>
        ) : (
          <p className="mt-2 flex items-center gap-2 text-[13px] leading-relaxed text-muted-foreground">
            <TrendingUp aria-hidden="true" className="size-4 shrink-0 text-primary" />
            Cuando empiecen las reservas verás aquí el reparto entre comidas y cenas.
          </p>
        )}
      </div>

      <details className="group mt-4">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-md py-1 text-xs font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
          <ChevronDown
            aria-hidden="true"
            className="size-3.5 transition-transform duration-200 group-open:rotate-180"
          />
          Ver datos mensuales
        </summary>
        <div className="mt-2.5 overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[300px] border-collapse text-left text-[13px]">
            <caption className="sr-only">
              Reservas activas y comensales por mes en los últimos 12 meses
            </caption>
            <thead className="bg-muted/60 text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3.5 py-2.5 font-medium">
                  Mes
                </th>
                <th scope="col" className="px-3.5 py-2.5 text-right font-medium">
                  Reservas
                </th>
                <th scope="col" className="px-3.5 py-2.5 text-right font-medium">
                  Comensales
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {monthly.map((month) => (
                <tr key={month.monthKey}>
                  <th
                    scope="row"
                    className="px-3.5 py-2 font-normal text-foreground"
                  >
                    {formatLongMonth(month.monthKey)}
                  </th>
                  <td className="px-3.5 py-2 text-right tabular-nums text-muted-foreground">
                    {formatNumber(month.count)}
                  </td>
                  <td className="px-3.5 py-2 text-right tabular-nums text-muted-foreground">
                    {formatNumber(month.diners)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
