"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PAGE_LIMITS, type ActivityPageLimit } from "./activity-view";

interface ActivityPaginationProps {
  page: number;
  totalPages: number;
  totalCount: number;
  limit: ActivityPageLimit;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: ActivityPageLimit) => void;
}

function pageItems(current: number, total: number): (number | "left" | "right")[] {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  const items: (number | "left" | "right")[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) items.push("left");
  for (let page = start; page <= end; page += 1) items.push(page);
  if (end < total - 1) items.push("right");
  items.push(total);
  return items;
}

export default function ActivityPagination({
  page,
  totalPages,
  totalCount,
  limit,
  onPageChange,
  onLimitChange,
}: ActivityPaginationProps) {
  const start = totalCount === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(page * limit, totalCount);

  return (
    <footer className="flex flex-col gap-4 border-t border-border/75 px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
        <p className="text-[13px] text-muted-foreground">
          Mostrando{" "}
          <span className="font-medium text-foreground">
            {start}–{end}
          </span>{" "}
          de{" "}
          <span className="font-medium text-foreground">
            {totalCount.toLocaleString("es-ES")}
          </span>{" "}
          {totalCount === 1 ? "evento" : "eventos"}
        </p>
        <label className="inline-flex items-center gap-2 text-[13px] text-muted-foreground">
          Mostrar
          <select
            aria-label="Eventos por página"
            value={limit}
            onChange={(event) =>
              onLimitChange(Number(event.target.value) as ActivityPageLimit)
            }
            className="h-8 rounded-lg border border-input bg-card px-2 text-[13px] font-medium text-foreground outline-none transition-colors hover:border-primary/40 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
          >
            {PAGE_LIMITS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          por página
        </label>
      </div>

      {totalPages > 1 ? (
        <nav
          aria-label="Páginas de actividad"
          className="flex items-center justify-between gap-2 sm:justify-end"
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 rounded-full px-3.5"
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
          >
            <ChevronLeft aria-hidden="true" />
            Anterior
          </Button>

          <span className="text-xs font-medium text-muted-foreground sm:hidden">
            Página {page} de {totalPages}
          </span>

          <div className="hidden items-center gap-1 sm:flex">
            {pageItems(page, totalPages).map((item) =>
              typeof item === "number" ? (
                <Button
                  key={item}
                  type="button"
                  variant={item === page ? "default" : "ghost"}
                  size="sm"
                  aria-label={`Página ${item}`}
                  aria-current={item === page ? "page" : undefined}
                  onClick={() => onPageChange(item)}
                  className="size-9 rounded-full px-0 tabular-nums"
                >
                  {item}
                </Button>
              ) : (
                <span
                  key={item}
                  aria-hidden="true"
                  className="grid size-8 place-items-center text-sm text-muted-foreground"
                >
                  …
                </span>
              )
            )}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 rounded-full px-3.5"
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages}
          >
            Siguiente
            <ChevronRight aria-hidden="true" />
          </Button>
        </nav>
      ) : null}
    </footer>
  );
}
