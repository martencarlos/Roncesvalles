"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { DashboardSnapshot } from "@/lib/dashboard-types";
import BookingRhythm from "./dashboard/BookingRhythm";
import CommunityWidget from "./dashboard/CommunityWidget";
import { DashboardBodySkeleton } from "./dashboard/DashboardSkeleton";
import { formatUpdatedTime } from "./dashboard/dashboard-format";
import PulseRibbon from "./dashboard/PulseRibbon";
import TodayBoard from "./dashboard/TodayBoard";
import UpcomingReservations from "./dashboard/UpcomingReservations";

interface AdminDashboardProps {
  adminName?: string | null;
  todayLabel: string;
}

function DashboardErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="dash-panel rounded-[1.75rem] px-6 py-12 sm:px-10 sm:py-16"
    >
      <div className="max-w-lg">
        <span className="grid size-11 place-items-center rounded-2xl bg-destructive/10 text-destructive">
          <TriangleAlert aria-hidden="true" className="size-5" />
        </span>
        <h2 className="mt-4 text-xl font-semibold tracking-[-0.02em]">
          No pudimos cargar el panel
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

async function requestDashboard(
  signal?: AbortSignal
): Promise<DashboardSnapshot> {
  const response = await fetch("/api/dashboard", {
    cache: "no-store",
    headers: { Accept: "application/json" },
    signal,
  });

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error(
        "Tu sesión ha caducado. Vuelve a iniciar sesión para ver el panel."
      );
    }
    throw new Error(
      "El servidor no pudo preparar los datos. Inténtalo de nuevo en unos segundos."
    );
  }

  return (await response.json()) as DashboardSnapshot;
}

function dashboardErrorMessage(caught: unknown): string {
  return caught instanceof Error
    ? caught.message
    : "No se pudieron cargar los datos del panel.";
}

export default function AdminDashboard({
  adminName,
  todayLabel,
}: AdminDashboardProps) {
  const [data, setData] = useState<DashboardSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const requestIdRef = useRef(0);
  const firstName = adminName?.trim().split(/\s+/)[0] ?? "";

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++requestIdRef.current;

    requestDashboard(controller.signal)
      .then((payload) => {
        if (requestId !== requestIdRef.current) return;
        setData(payload);
        setIsLoading(false);
      })
      .catch((caught: unknown) => {
        if (caught instanceof Error && caught.name === "AbortError") return;
        if (requestId !== requestIdRef.current) return;
        setError(dashboardErrorMessage(caught));
        setIsLoading(false);
      });

    return () => {
      controller.abort();
      requestIdRef.current += 1;
    };
  }, []);

  const handleRefresh = async () => {
    if (isLoading) return;
    const requestId = ++requestIdRef.current;
    setIsLoading(true);
    setError(null);

    try {
      const payload = await requestDashboard();
      if (requestId !== requestIdRef.current) return;
      setData(payload);
    } catch (caught) {
      if (requestId !== requestIdRef.current) return;
      setError(dashboardErrorMessage(caught));
    } finally {
      if (requestId === requestIdRef.current) setIsLoading(false);
    }
  };

  const updatedLabel = data
    ? `Actualizado a las ${formatUpdatedTime(data.generatedAt)}`
    : "Cargando datos…";
  const statusLabel = isLoading
    ? data
      ? "Actualizando datos…"
      : "Cargando datos…"
    : error
      ? data
        ? "No se pudo actualizar"
        : "No se pudo cargar"
      : updatedLabel;

  return (
    <div className="space-y-5 sm:space-y-6">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <Link
            href="/admin"
            className="group inline-flex items-center gap-1.5 rounded-md text-[13px] font-medium text-muted-foreground outline-none transition-colors duration-200 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <ArrowLeft
              aria-hidden="true"
              className="size-3.5 transition-transform duration-200 group-hover:-translate-x-0.5"
            />
            Volver al panel
          </Link>
          <h1 className="mt-3 text-[1.9rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2.3rem]">
            {firstName ? `Hola, ${firstName}.` : "Hola de nuevo."}
          </h1>
          <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
            Lo que viene en Roncesvalles, {todayLabel}.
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
                error ? "bg-destructive" : "bg-success"
              }`}
            />
            {statusLabel}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={isLoading}
            className="h-9 rounded-full px-4"
          >
            <RefreshCw
              aria-hidden="true"
              data-loading={isLoading}
              className="dash-refresh-icon size-3.5"
            />
            {isLoading && data ? "Actualizando…" : "Actualizar"}
          </Button>
          <Button asChild size="sm" className="h-9 rounded-full px-4">
            <Link href="/admin/bookings">
              <CalendarDays aria-hidden="true" />
              Gestionar reservas
            </Link>
          </Button>
        </div>
      </header>

      {data ? (
        <div aria-busy={isLoading} className="space-y-5">
          {error ? (
            <Alert
              variant="destructive"
              className="rounded-2xl border-destructive/25 bg-destructive/[0.045] px-4 py-3.5"
            >
              <AlertCircle aria-hidden="true" />
              <AlertTitle>No pudimos actualizar el panel</AlertTitle>
              <AlertDescription className="text-foreground/75">
                <p>{error} Se muestran los últimos datos disponibles.</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleRefresh}
                  disabled={isLoading}
                  className="mt-1 h-8 rounded-full"
                >
                  Reintentar
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="grid gap-5 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <TodayBoard today={data.today} />
            </div>
            <div className="lg:col-span-4">
              <UpcomingReservations
                upcoming={data.upcoming}
                total={data.upcomingCount}
                pending={data.pendingCount}
              />
            </div>
          </div>

          <PulseRibbon week={data.week} community={data.community} />

          <div className="grid gap-5 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <BookingRhythm
                monthly={data.monthly}
                serviceMix={data.serviceMix}
              />
            </div>
            <div className="lg:col-span-4">
              <CommunityWidget community={data.community} />
            </div>
          </div>
        </div>
      ) : error ? (
        <DashboardErrorState message={error} onRetry={handleRefresh} />
      ) : (
        <div aria-busy="true">
          <DashboardBodySkeleton />
        </div>
      )}
    </div>
  );
}
