"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";

interface ActivitySearchProps {
  initialValue: string;
  onCommit: (value: string) => void;
}

export default function ActivitySearch({
  initialValue,
  onCommit,
}: ActivitySearchProps) {
  const [value, setValue] = useState(initialValue);
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      if (
        event.key !== "/" ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target?.matches(
          "input, textarea, select, [contenteditable='true']"
        )
      ) {
        return;
      }
      event.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  const scheduleCommit = (next: string) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    const normalized = next.trim();
    if (normalized === initialValue.trim()) return;
    timerRef.current = setTimeout(() => onCommit(normalized), 320);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (timerRef.current) clearTimeout(timerRef.current);
    onCommit(value.trim());
    inputRef.current?.blur();
  };

  const clearSearch = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setValue("");
    onCommit("");
    inputRef.current?.focus();
  };

  return (
    <form role="search" onSubmit={handleSubmit} className="relative">
      <label htmlFor="activity-search" className="sr-only">
        Buscar en la actividad
      </label>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-4 top-1/2 size-[1.1rem] -translate-y-1/2 text-[var(--activity-gold)]"
      />
      <input
        ref={inputRef}
        id="activity-search"
        type="search"
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          scheduleCommit(event.target.value);
        }}
        placeholder="Buscar persona, apto. o detalle…"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
        aria-describedby="activity-search-hint"
        className="activity-search h-12 w-full rounded-2xl border border-white/15 bg-white/[0.075] pl-11 pr-12 text-sm text-[var(--activity-dock-ink)] outline-none transition-[background-color,border-color,box-shadow] duration-200 placeholder:text-[var(--activity-dock-muted)] focus:border-[var(--activity-gold)]/75 focus:bg-white/[0.11] focus-visible:ring-2 focus-visible:ring-[var(--activity-gold)]/25"
      />
      {value ? (
        <button
          type="button"
          onClick={clearSearch}
          aria-label="Limpiar búsqueda"
          className="absolute right-2.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-[var(--activity-dock-muted)] outline-none transition-colors duration-150 hover:bg-white/10 hover:text-[var(--activity-dock-ink)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--activity-gold)]"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : (
        <kbd
          aria-hidden="true"
          className="pointer-events-none absolute right-3.5 top-1/2 hidden -translate-y-1/2 rounded-md border border-white/15 bg-white/[0.06] px-2 py-1 text-[11px] font-medium leading-none text-[var(--activity-dock-muted)] sm:block"
        >
          /
        </kbd>
      )}
    </form>
  );
}
