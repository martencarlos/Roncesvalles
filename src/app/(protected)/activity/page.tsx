"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  ChevronDown,
  LoaderCircle,
  RefreshCw,
  RotateCcw,
  ScrollText,
  SearchX,
  SlidersHorizontal,
  TriangleAlert,
  X,
  type LucideIcon,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { PageContainer } from "@/components/layout/PageShell";
import { ACTIVITY_KINDS_BY_CATEGORY } from "@/lib/activity-classification";
import { getCommunityDayKey } from "@/lib/booking-policy";
import type {
  ActivityKind,
  ActivityResponse,
} from "@/lib/activity-types";
import { getApartmentLabel } from "@/lib/utils";
import ActivityEvent from "@/components/activity/ActivityEvent";
import ActivityPagination from "@/components/activity/ActivityPagination";
import ActivitySearch from "@/components/activity/ActivitySearch";
import {
  ActivityBodySkeleton,
  default as ActivitySkeleton,
} from "@/components/activity/ActivitySkeleton";
import {
  addActivityDays,
  formatActivityDayLabel,
  formatActivityUpdated,
  formatDayKeyShort,
  groupActivityByDay,
} from "@/components/activity/activity-display";
import {
  CATEGORY_FILTER_ORDER,
  CATEGORY_META,
  KIND_META,
  type VisibleActivityCategory,
} from "@/components/activity/activity-meta";
import {
  ACTIVITY_PERIODS,
  buildActivityApiUrl,
  getPeriodRange,
  parseActivityViewState,
  PERIOD_LABELS,
  type ActivityPageLimit,
  type ActivityPeriod,
} from "@/components/activity/activity-view";
import "@/styles/activity.css";

const SELECT_CLASS =
  "h-10 w-full appearance-none rounded-xl border border-input bg-card px-3 pr-9 text-sm font-medium text-foreground outline-none transition-colors duration-150 hover:border-primary/40 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40";

function FilterField({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-2 block text-xs font-medium text-muted-foreground"
      >
        {label}
      </label>
      <div className="relative">
        {children}
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        />
      </div>
    </div>
  );
}

function CategoryTab({
  label,
  count,
  active,
  onClick,
  Icon,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
  Icon: LucideIcon;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-3.5 text-[13px] font-medium outline-none transition-[background-color,border-color,color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--activity-gold)] ${
        active
          ? "border-transparent bg-[var(--activity-gold)] text-[var(--activity-gold-ink)] shadow-[0_4px_14px_-6px_rgba(0,0,0,0.45)]"
          : "border-white/15 bg-white/[0.035] text-[var(--activity-dock-ink)] hover:border-white/25 hover:bg-white/[0.09]"
      }`}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      <span>{label}</span>
      <span
        className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums ${
          active
            ? "bg-[#173329]/10 text-[var(--activity-gold-ink)]"
            : "bg-white/10 text-[var(--activity-dock-muted)]"
        }`}
      >
        {count.toLocaleString("es-ES")}
      </span>
    </button>
  );
}

function ActivityErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="activity-panel rounded-[1.75rem] px-6 py-12 sm:px-10 sm:py-16"
    >
      <div className="max-w-lg">
        <span className="grid size-11 place-items-center rounded-2xl bg-destructive/10 text-destructive">
          <TriangleAlert aria-hidden="true" className="size-5" />
        </span>
        <h2 className="mt-4 text-xl font-semibold tracking-[-0.02em]">
          No pudimos cargar la actividad
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {message}
        </p>
        <Button type="button" onClick={onRetry} className="mt-5">
          <RefreshCw aria-hidden="true" />
          Reintentar
        </Button>
      </div>
    </div>
  );
}

function ActivityContent() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const { data: session } = useSession();
  const todayKey = getCommunityDayKey(new Date());
  const state = parseActivityViewState(
    new URLSearchParams(searchParams.toString()),
    todayKey
  );
  const apiUrl = buildActivityApiUrl(state, todayKey);

  const [result, setResult] = useState<{
    key: string;
    payload: ActivityResponse;
  } | null>(null);
  const [error, setError] = useState<{ key: string; message: string } | null>(
    null
  );
  const [refreshToken, setRefreshToken] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const resultsRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    fetch(apiUrl, {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          if (response.status === 401) {
            throw new Error(
              "Tu sesión ha caducado. Vuelve a iniciar sesión para consultar la actividad."
            );
          }
          throw new Error(
            "El servidor no pudo preparar la cronología. Inténtalo de nuevo en unos segundos."
          );
        }
        return (await response.json()) as ActivityResponse;
      })
      .then((payload) => {
        if (!active) return;
        setResult({ key: apiUrl, payload });
        setError(null);
      })
      .catch((caught: unknown) => {
        if (caught instanceof Error && caught.name === "AbortError") return;
        if (!active) return;
        setError({
          key: apiUrl,
          message:
            caught instanceof Error
              ? caught.message
              : "No se pudo cargar la actividad.",
        });
      })
      .finally(() => {
        if (active) setIsRefreshing(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [apiUrl, refreshToken]);

  const currentError = error?.key === apiUrl ? error : null;
  const isCurrentResult = result?.key === apiUrl;
  const showStaleError = Boolean(currentError && isCurrentResult && result?.payload);
  const showFullError = Boolean(currentError && !showStaleError);
  const payload = showStaleError
    ? result?.payload ?? null
    : showFullError
      ? null
      : result?.payload ?? null;
  const isUpdating =
    isRefreshing || (!currentError && (!result || result.key !== apiUrl));

  const role = session?.user?.role;
  const canFilterByApartment = Boolean(role && role !== "user");
  const backHref = role === "it_admin" ? "/admin" : role ? "/bookings" : "/";
  const backLabel =
    role === "it_admin" ? "Volver al panel" : "Volver a reservas";

  const statusLabel = isUpdating
    ? payload
      ? "Actualizando actividad…"
      : "Cargando actividad…"
    : currentError
      ? payload
        ? "No se pudo actualizar"
        : "No se pudo cargar"
      : payload
        ? `Actualizado a las ${formatActivityUpdated(payload.generatedAt)}`
        : "Cargando actividad…";

  const replaceParams = (mutate: (params: URLSearchParams) => void) => {
    const next = new URLSearchParams(searchParams.toString());
    mutate(next);
    const query = next.toString();
    window.history.replaceState(null, "", `${pathname}${query ? `?${query}` : ""}`);
  };

  const commitSearch = (value: string) => {
    replaceParams((params) => {
      if (value) params.set("q", value);
      else params.delete("q");
      params.delete("page");
    });
  };

  const changeCategory = (value: "all" | VisibleActivityCategory) => {
    replaceParams((params) => {
      if (value === "all") {
        params.delete("category");
        params.delete("kind");
      } else {
        params.set("category", value);
        const currentKind = params.get("kind");
        if (
          currentKind &&
          !ACTIVITY_KINDS_BY_CATEGORY[value].includes(currentKind as ActivityKind)
        ) {
          params.delete("kind");
        }
      }
      params.delete("page");
    });
  };

  const changeKind = (value: string) => {
    replaceParams((params) => {
      if (value === "all") {
        params.delete("kind");
      } else {
        const kind = value as ActivityKind;
        params.set("kind", kind);
        const category = KIND_META[kind].category;
        if (category !== "other") params.set("category", category);
      }
      params.delete("page");
    });
  };

  const changePeriod = (value: ActivityPeriod) => {
    replaceParams((params) => {
      if (value === "all") {
        params.delete("period");
        params.delete("from");
        params.delete("to");
      } else if (value === "custom") {
        params.set("period", "custom");
        params.set("from", state.from ?? addActivityDays(todayKey, -29));
        params.set("to", state.to ?? todayKey);
      } else {
        params.set("period", value);
        params.delete("from");
        params.delete("to");
      }
      params.delete("page");
    });
  };

  const changeCustomDate = (field: "from" | "to", value: string) => {
    replaceParams((params) => {
      params.set("period", "custom");
      if (value) params.set(field, value);
      else params.delete(field);
      params.delete("page");
    });
  };

  const changeApartment = (value: string) => {
    replaceParams((params) => {
      if (value === "all") params.delete("apartment");
      else params.set("apartment", value);
      params.delete("page");
    });
  };

  const changeLimit = (value: ActivityPageLimit) => {
    replaceParams((params) => {
      if (value === 20) params.delete("limit");
      else params.set("limit", String(value));
      params.delete("page");
    });
  };

  const changePage = (page: number) => {
    replaceParams((params) => {
      if (page <= 1) params.delete("page");
      else params.set("page", String(page));
    });
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    resultsRef.current?.scrollIntoView({
      behavior: reduce ? "auto" : "smooth",
      block: "start",
    });
  };

  const clearAll = () => {
    window.history.replaceState(null, "", pathname);
  };

  const hasActiveFilters =
    Boolean(state.q) ||
    state.category !== "all" ||
    state.kind !== "all" ||
    state.apartment !== null ||
    state.period !== "all";

  const chips: { key: string; label: string; remove: () => void }[] = [];
  if (state.q) {
    chips.push({
      key: "q",
      label: `Búsqueda: «${state.q}»`,
      remove: () => commitSearch(""),
    });
  }
  if (state.kind !== "all") {
    chips.push({
      key: "kind",
      label: KIND_META[state.kind].label,
      remove: () => changeKind("all"),
    });
  }
  if (state.period !== "all") {
    let label = PERIOD_LABELS[state.period];
    if (state.period === "custom") {
      const range = getPeriodRange(state, todayKey);
      if (range.from && range.to) {
        label =
          range.from === range.to
            ? formatDayKeyShort(range.from)
            : `${formatDayKeyShort(range.from)} – ${formatDayKeyShort(range.to)}`;
      } else if (range.from) {
        label = `Desde ${formatDayKeyShort(range.from)}`;
      } else if (range.to) {
        label = `Hasta ${formatDayKeyShort(range.to)}`;
      }
    }
    chips.push({
      key: "period",
      label,
      remove: () => changePeriod("all"),
    });
  }
  if (state.apartment !== null) {
    chips.push({
      key: "apartment",
      label: `Apto. ${getApartmentLabel(state.apartment)}`,
      remove: () => changeApartment("all"),
    });
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <Link
            href={backHref}
            className="group inline-flex items-center gap-1.5 rounded-md text-[13px] font-medium text-muted-foreground outline-none transition-colors duration-200 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <ArrowLeft
              aria-hidden="true"
              className="size-3.5 transition-transform duration-200 group-hover:-translate-x-0.5"
            />
            {backLabel}
          </Link>
          <h1 className="mt-3 text-[1.9rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2.3rem]">
            Actividad
          </h1>
          <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
            El historial de lo que cambia en Roncesvalles: reservas, cuentas,
            feedback y bloqueos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            role="status"
            aria-live="polite"
            className="mr-1 inline-flex w-full items-center gap-1.5 text-xs text-muted-foreground sm:w-auto"
          >
            <span
              aria-hidden="true"
              className={`size-1.5 shrink-0 rounded-full ${
                currentError ? "bg-destructive" : "bg-success"
              }`}
            />
            {statusLabel}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (isUpdating) return;
              setIsRefreshing(true);
              setError(null);
              setRefreshToken((value) => value + 1);
            }}
            disabled={isUpdating}
            className="h-9 rounded-full px-4"
          >
            <RefreshCw
              aria-hidden="true"
              className={`size-3.5 ${isUpdating ? "activity-spinning" : ""}`}
            />
            {isUpdating && payload ? "Actualizando…" : "Actualizar"}
          </Button>
        </div>
      </header>

      {showStaleError && currentError ? (
        <Alert
          variant="destructive"
          className="rounded-2xl border-destructive/25 bg-destructive/[0.045] px-4 py-3.5"
        >
          <AlertCircle aria-hidden="true" />
          <AlertTitle>No pudimos actualizar la actividad</AlertTitle>
          <AlertDescription className="text-foreground/75">
            <p>{currentError.message} Se muestran los últimos datos disponibles.</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setIsRefreshing(true);
                setError(null);
                setRefreshToken((value) => value + 1);
              }}
              className="mt-1 h-8 rounded-full"
            >
              Reintentar
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {showFullError && currentError ? (
        <ActivityErrorState
          message={currentError.message}
          onRetry={() => {
            setIsRefreshing(true);
            setError(null);
            setRefreshToken((value) => value + 1);
          }}
        />
      ) : payload ? (
        <>
          <section
            aria-label="Buscar y explorar la actividad"
            className="activity-dock rounded-[1.75rem] p-5 sm:p-7"
          >
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <span className="text-[2.5rem] font-medium leading-none tracking-[-0.04em] text-[var(--activity-dock-ink)] sm:text-[3rem]">
                    {payload.totalCount.toLocaleString("es-ES")}
                  </span>
                  <span className="text-sm text-[var(--activity-dock-muted)]">
                    {payload.totalCount === 1 ? "evento" : "eventos"}
                  </span>
                </div>
                <p className="mt-2 max-w-[46ch] text-[13px] leading-relaxed text-[var(--activity-dock-muted)]">
                  {hasActiveFilters
                    ? "Coinciden con tu búsqueda y filtros actuales."
                    : "Cada reserva, cuenta y decisión administrativa, en orden."}
                </p>
              </div>

              <div className="w-full lg:max-w-[520px]">
                <ActivitySearch
                  key={state.q}
                  initialValue={state.q}
                  onCommit={commitSearch}
                />
                <p
                  id="activity-search-hint"
                  className="mt-2.5 text-xs leading-relaxed text-[var(--activity-dock-muted)]"
                >
                  Prueba con «feedback», «Carlos» o «Apto. 12».
                  <span className="hidden sm:inline">
                    {" "}Pulsa{" "}
                    <kbd className="rounded border border-white/15 bg-white/[0.07] px-1.5 py-0.5 font-sans text-[10px] font-medium text-[var(--activity-dock-ink)]">
                      /
                    </kbd>{" "}
                    para buscar.
                  </span>
                </p>
              </div>
            </div>

            <div
              role="group"
              aria-label="Categorías de actividad"
              className="mt-6 flex flex-wrap gap-2 border-t border-white/10 pt-5"
            >
              <CategoryTab
                label="Todas"
                count={payload.facets.all}
                active={state.category === "all"}
                onClick={() => changeCategory("all")}
                Icon={ScrollText}
              />
              {CATEGORY_FILTER_ORDER.map((category) => {
                const meta = CATEGORY_META[category];
                return (
                  <CategoryTab
                    key={category}
                    label={meta.plural}
                    count={payload.facets[category]}
                    active={state.category === category}
                    onClick={() => changeCategory(category)}
                    Icon={meta.Icon}
                  />
                );
              })}
            </div>
          </section>

          <section
            aria-labelledby="activity-filters-title"
            className="activity-panel rounded-[1.75rem] p-5 sm:p-6"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2
                id="activity-filters-title"
                className="flex items-center gap-2 text-sm font-semibold tracking-[-0.01em]"
              >
                <SlidersHorizontal
                  aria-hidden="true"
                  className="size-4 text-[var(--activity-booking-ink)]"
                />
                Filtros
              </h2>
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={clearAll}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-muted-foreground outline-none transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <RotateCcw aria-hidden="true" className="size-3.5" />
                  Limpiar todo
                </button>
              ) : null}
            </div>

            <div
              className={`grid gap-4 sm:grid-cols-2 ${
                canFilterByApartment ? "xl:grid-cols-3" : "xl:max-w-3xl xl:grid-cols-2"
              }`}
            >
              <FilterField id="activity-kind" label="Tipo de evento">
                <select
                  id="activity-kind"
                  value={state.kind}
                  onChange={(event) => changeKind(event.target.value)}
                  className={SELECT_CLASS}
                >
                  {state.category === "all" ? (
                    <>
                      <option value="all">Todos los tipos</option>
                      {CATEGORY_FILTER_ORDER.map((category) => (
                        <optgroup
                          key={category}
                          label={CATEGORY_META[category].plural}
                        >
                          {ACTIVITY_KINDS_BY_CATEGORY[category].map((kind) => (
                            <option key={kind} value={kind}>
                              {KIND_META[kind].label}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </>
                  ) : (
                    <>
                      <option value="all">
                        Todos: {CATEGORY_META[state.category].plural}
                      </option>
                      {ACTIVITY_KINDS_BY_CATEGORY[state.category].map((kind) => (
                        <option key={kind} value={kind}>
                          {KIND_META[kind].label}
                        </option>
                      ))}
                    </>
                  )}
                </select>
              </FilterField>

              <FilterField id="activity-period" label="Periodo">
                <select
                  id="activity-period"
                  value={state.period}
                  onChange={(event) =>
                    changePeriod(event.target.value as ActivityPeriod)
                  }
                  className={SELECT_CLASS}
                >
                  {ACTIVITY_PERIODS.map((period) => (
                    <option key={period} value={period}>
                      {PERIOD_LABELS[period]}
                    </option>
                  ))}
                </select>
              </FilterField>

              {canFilterByApartment ? (
                <FilterField id="activity-apartment" label="Apartamento">
                  <select
                    id="activity-apartment"
                    value={state.apartment ?? "all"}
                    onChange={(event) => changeApartment(event.target.value)}
                    className={SELECT_CLASS}
                  >
                    <option value="all">Todos los apartamentos</option>
                    {Array.from({ length: 48 }, (_, index) => index + 1).map(
                      (apartment) => (
                        <option key={apartment} value={apartment}>
                          Apto. {getApartmentLabel(apartment)}
                        </option>
                      )
                    )}
                  </select>
                </FilterField>
              ) : null}
            </div>

            {state.period === "custom" ? (
              <div className="mt-4 grid gap-4 rounded-2xl border border-border/70 bg-muted/30 p-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="activity-from"
                    className="mb-2 block text-xs font-medium text-muted-foreground"
                  >
                    Desde
                  </label>
                  <input
                    id="activity-from"
                    type="date"
                    value={state.from ?? ""}
                    max={state.to ?? undefined}
                    onChange={(event) =>
                      changeCustomDate("from", event.target.value)
                    }
                    className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm font-medium text-foreground outline-none transition-colors hover:border-primary/40 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
                  />
                </div>
                <div>
                  <label
                    htmlFor="activity-to"
                    className="mb-2 block text-xs font-medium text-muted-foreground"
                  >
                    Hasta
                  </label>
                  <input
                    id="activity-to"
                    type="date"
                    value={state.to ?? ""}
                    min={state.from ?? undefined}
                    onChange={(event) =>
                      changeCustomDate("to", event.target.value)
                    }
                    className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm font-medium text-foreground outline-none transition-colors hover:border-primary/40 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
                  />
                </div>
              </div>
            ) : null}

            {chips.length > 0 ? (
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/70 pt-4">
                <span className="mr-1 text-xs font-medium text-muted-foreground">
                  Filtros activos
                </span>
                {chips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    aria-label={`Quitar filtro ${chip.label}`}
                    onClick={chip.remove}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-secondary py-1.5 pl-3 pr-2 text-xs font-medium text-secondary-foreground outline-none transition-colors duration-150 hover:border-destructive/30 hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    <span className="truncate">{chip.label}</span>
                    <X aria-hidden="true" className="size-3.5 shrink-0" />
                  </button>
                ))}
              </div>
            ) : null}
          </section>

          <section
            ref={resultsRef}
            aria-labelledby="timeline-title"
            aria-busy={isUpdating}
            className="activity-panel scroll-mt-28 overflow-hidden rounded-[1.75rem] md:scroll-mt-20"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-5 sm:px-6">
              <div>
                <h2
                  id="timeline-title"
                  className="text-[1.15rem] font-semibold leading-tight tracking-[-0.02em]"
                >
                  Cronología
                </h2>
                <p className="mt-1.5 text-[13px] leading-snug text-muted-foreground">
                  {payload.totalCount === 0
                    ? "Sin eventos que mostrar."
                    : `${payload.totalCount.toLocaleString("es-ES")} ${
                        payload.totalCount === 1 ? "evento" : "eventos"
                      } · del más reciente al más antiguo.`}
                </p>
              </div>
              {isUpdating ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-secondary/70 px-3 py-1.5 text-xs font-medium text-muted-foreground">
                  <LoaderCircle
                    aria-hidden="true"
                    className="activity-spinning size-3.5"
                  />
                  Actualizando…
                </span>
              ) : null}
            </div>

            {payload.logs.length > 0 ? (
              <>
                {groupActivityByDay(payload.logs).map((group, groupIndex) => {
                  const headingId = `activity-day-${group.dayKey}`;
                  return (
                    <section
                      key={group.dayKey}
                      aria-labelledby={headingId}
                      className="border-t border-border/75"
                    >
                      <div
                        className={`flex items-center justify-between gap-3 px-5 py-2.5 sm:px-6 ${
                          groupIndex % 2 === 0 ? "bg-muted/40" : "bg-muted/25"
                        }`}
                      >
                        <h3
                          id={headingId}
                          className="flex min-w-0 items-center gap-2 text-xs font-semibold leading-relaxed text-foreground"
                        >
                          <CalendarDays
                            aria-hidden="true"
                            className="size-3.5 shrink-0 text-muted-foreground"
                          />
                          {formatActivityDayLabel(group.dayKey, todayKey)}
                        </h3>
                        <span className="shrink-0 text-[11px] font-medium tabular-nums text-muted-foreground">
                          {group.events.length}{" "}
                          {group.events.length === 1 ? "evento" : "eventos"}
                        </span>
                      </div>
                      <ol className="divide-y divide-border/60">
                        {group.events.map((log, index) => (
                          <ActivityEvent
                            key={log._id}
                            log={log}
                            isLast={index === group.events.length - 1}
                          />
                        ))}
                      </ol>
                    </section>
                  );
                })}
                <ActivityPagination
                  page={payload.page}
                  totalPages={payload.totalPages}
                  totalCount={payload.totalCount}
                  limit={state.limit}
                  onPageChange={changePage}
                  onLimitChange={changeLimit}
                />
              </>
            ) : (
              <div className="flex flex-col items-center border-t border-border/75 px-6 py-16 text-center">
                <span className="grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
                  {hasActiveFilters ? (
                    <SearchX aria-hidden="true" className="size-5" />
                  ) : (
                    <Activity aria-hidden="true" className="size-5" />
                  )}
                </span>
                <h3 className="mt-4 text-base font-semibold tracking-[-0.01em]">
                  {hasActiveFilters
                    ? "Sin resultados para estos filtros"
                    : "Todavía no hay actividad registrada"}
                </h3>
                <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">
                  {hasActiveFilters
                    ? "Prueba con otra búsqueda, amplía el periodo o revisa otra categoría."
                    : "Cuando alguien haga una reserva o cambie una cuenta, lo verás aquí."}
                </p>
                {hasActiveFilters ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={clearAll}
                    className="mt-4 h-9 rounded-full px-4"
                  >
                    <RotateCcw aria-hidden="true" />
                    Limpiar filtros
                  </Button>
                ) : null}
              </div>
            )}
          </section>
        </>
      ) : (
        <ActivityBodySkeleton />
      )}
    </div>
  );
}

export default function ActivityPage() {
  return (
    <PageContainer className="activity-world pb-16 pt-6 sm:pt-8">
      <Suspense fallback={<ActivitySkeleton />}>
        <ActivityContent />
      </Suspense>
    </PageContainer>
  );
}
