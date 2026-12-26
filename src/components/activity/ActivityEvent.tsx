import { House, UserRound } from "lucide-react";
import type { ActivityLogEntry } from "@/lib/activity-types";
import { getApartmentLabel } from "@/lib/utils";
import {
  actorRoleLabel,
  CATEGORY_META,
  KIND_META,
} from "./activity-meta";
import {
  formatActivityClock,
  formatActivityFullDate,
} from "./activity-display";

interface ActivityEventProps {
  log: ActivityLogEntry;
  isLast: boolean;
}

export default function ActivityEvent({ log, isLast }: ActivityEventProps) {
  const kind = KIND_META[log.kind] ?? KIND_META.other;
  const category = CATEGORY_META[log.category] ?? CATEGORY_META.other;
  const Icon = kind.Icon;
  const role = actorRoleLabel(log.actorRole);
  const actorLabel = log.actorName
    ? `${log.actorName}${role ? ` · ${role}` : ""}`
    : null;

  return (
    <li className="group relative flex gap-3.5 px-4 py-4 transition-colors duration-200 hover:bg-muted/30 sm:gap-4 sm:px-6">
      <div className="relative flex flex-col items-center self-stretch">
        <span
          className={`relative z-10 grid size-9 shrink-0 place-items-center rounded-[0.85rem] ${category.iconClass}`}
        >
          <Icon aria-hidden="true" className="size-[1.05rem]" strokeWidth={1.9} />
        </span>
        {!isLast ? (
          <span
            aria-hidden="true"
            className="absolute top-9 -bottom-8 w-px bg-border/80"
          />
        ) : null}
      </div>

      <div className="min-w-0 flex-1 pb-0.5">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <h4 className="text-sm font-semibold leading-6 tracking-[-0.01em] text-foreground">
            {kind.label}
          </h4>
          <time
            dateTime={log.timestamp}
            title={formatActivityFullDate(log.timestamp)}
            className="shrink-0 pt-0.5 text-xs font-medium tabular-nums text-muted-foreground"
          >
            {formatActivityClock(log.timestamp)}
          </time>
        </div>

        <p className="mt-0.5 break-words text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
          {log.details}
        </p>

        {actorLabel || log.apartmentNumber !== undefined ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {actorLabel ? (
              <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border/80 bg-card px-2.5 py-1 text-[11px] font-medium leading-none text-muted-foreground">
                <UserRound aria-hidden="true" className="size-3 shrink-0" />
                <span className="truncate">{actorLabel}</span>
              </span>
            ) : null}
            {log.apartmentNumber !== undefined ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-card px-2.5 py-1 text-[11px] font-medium leading-none text-muted-foreground">
                <House aria-hidden="true" className="size-3 shrink-0" />
                Apto. {getApartmentLabel(log.apartmentNumber)}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}
