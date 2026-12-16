"use client";

import { Fragment, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Download, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { AccountChoice, CardChoice, CategoryChoice } from "@/components/forms/entity-selects";
import type { InstitutionChoice } from "@/components/forms/institution-select";
import { addDays, addMonths, monthKey, monthRange, todayIso } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { TRANSACTION_SOURCE_LABELS, TRANSACTION_TYPE_LABELS } from "../domain/ledger";

const ALL = "__all__";

type Preset = { key: string; label: string; range: () => { from?: string; to?: string } };

const PRESETS: Preset[] = [
  { key: "month", label: "Este mes", range: () => monthRange(monthKey(todayIso())) },
  { key: "prev", label: "Mes anterior", range: () => monthRange(addMonths(monthKey(todayIso()), -1)) },
  { key: "30", label: "Últimos 30 días", range: () => ({ from: addDays(todayIso(), -29), to: todayIso() }) },
  { key: "90", label: "Últimos 90 días", range: () => ({ from: addDays(todayIso(), -89), to: todayIso() }) },
  { key: "year", label: "Este año", range: () => ({ from: `${todayIso().slice(0, 4)}-01-01`, to: todayIso() }) },
  { key: "all", label: "Todo", range: () => ({}) },
];

/**
 * Filtros del historial. Viven en la URL (?from=&to=&types=…) para que se
 * puedan recargar, compartir y exportar exactamente lo que se ve.
 */
export function TransactionFilters({
  accounts,
  cards,
  categories,
  institutions,
}: {
  accounts: AccountChoice[];
  cards: CardChoice[];
  categories: CategoryChoice[];
  institutions: InstitutionChoice[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(params.get("q") ?? "");
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function navigate(next: URLSearchParams) {
    const query = next.toString();
    startTransition(() => router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false }));
  }

  function update(changes: Record<string, string | null | undefined>) {
    // Se parte de la URL actual (no de un render anterior) para no revivir filtros ya cambiados.
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    next.delete("page");
    navigate(next);
  }

  // Búsqueda con espera de 350 ms para no recargar en cada tecla.
  function onSearchChange(value: string) {
    setQ(value);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => update({ q: value.trim() || null }), 350);
  }

  function clearFilters() {
    clearTimeout(searchTimer.current);
    setQ("");
    // Conserva solo el rango de fechas.
    const next = new URLSearchParams();
    if (from) next.set("from", from);
    if (to) next.set("to", to);
    navigate(next);
  }

  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const activePreset = PRESETS.find((p) => {
    const r = p.range();
    return (r.from ?? "") === from && (r.to ?? "") === to;
  });
  const list = (key: string) => (params.get(key) ?? "").split(",").filter(Boolean);
  const toggle = (key: string, value: string) => {
    const current = new Set(list(key));
    if (current.has(value)) current.delete(value);
    else current.add(value);
    update({ [key]: [...current].join(",") || null });
  };
  const types = list("types");
  const selectedAccounts = list("accounts");
  const selectedCategories = list("categories");
  const selectedCards = list("cards");
  const hasFilters = [...params.keys()].some((k) => k !== "page" && k !== "from" && k !== "to");

  return (
    <div className={cn("grid gap-3 transition-opacity", pending && "opacity-60")}>
      {/* Fila 1: rango de fechas (el filtro que más se usa va primero). */}
      <div className="flex flex-wrap items-center gap-2">
        {PRESETS.map((p) => (
          <Button
            key={p.key}
            size="sm"
            variant={activePreset?.key === p.key ? "default" : "outline"}
            aria-pressed={activePreset?.key === p.key}
            onClick={() => {
              const r = p.range();
              update({ from: r.from, to: r.to });
            }}
          >
            {p.label}
          </Button>
        ))}
        <div className="flex items-center gap-1.5">
          <Input
            type="date"
            aria-label="Desde"
            className="h-7 w-36 text-xs"
            value={from}
            onChange={(e) => update({ from: e.target.value })}
          />
          <span className="text-xs text-muted-foreground">a</span>
          <Input
            type="date"
            aria-label="Hasta"
            className="h-7 w-36 text-xs"
            value={to}
            onChange={(e) => update({ to: e.target.value })}
          />
        </div>
      </div>

      {/* Fila 2: dimensiones. */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-56">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            aria-label="Buscar movimientos"
            placeholder="Buscar en notas, categoría…"
            className="h-8 pl-8"
            value={q}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>

        <MultiSelect
          label="Tipo"
          selected={types}
          options={Object.entries(TRANSACTION_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
          onToggle={(v) => toggle("types", v)}
        />
        <MultiSelect
          label="Cuenta"
          selected={selectedAccounts}
          options={accounts.map((a) => ({
            value: a.id,
            label: a.institutionName ? `${a.name} · ${a.institutionName}` : a.name,
          }))}
          onToggle={(v) => toggle("accounts", v)}
        />
        <MultiSelect
          label="Categoría"
          selected={selectedCategories}
          options={[
            ...categories
              .filter((c) => c.kind === "EXPENSE")
              .map((c) => ({ value: c.id, label: c.name, group: "Gastos" })),
            ...categories
              .filter((c) => c.kind === "INCOME")
              .map((c) => ({ value: c.id, label: c.name, group: "Ingresos" })),
          ]}
          onToggle={(v) => toggle("categories", v)}
        />
        {cards.length ? (
          <MultiSelect
            label="Tarjeta"
            selected={selectedCards}
            // Agrupadas por tipo (el encabezado de grupo aparece cuando cambia).
            options={[...cards]
              .sort((a, b) => a.kind.localeCompare(b.kind))
              .map((c) => ({
                value: c.id,
                label: `${c.last4 ? `${c.name} •••• ${c.last4}` : c.name}${c.archived ? " (archivada)" : ""}`,
                group: c.kind === "CREDIT" ? "Crédito" : "Débito",
              }))}
            onToggle={(v) => toggle("cards", v)}
          />
        ) : null}
        <Select
          value={params.get("institution") ?? ALL}
          onValueChange={(v) => update({ institution: v === ALL ? null : v })}
        >
          <SelectTrigger size="sm" className="w-auto min-w-32" aria-label="Entidad">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todas las entidades</SelectItem>
            {institutions.map((i) => (
              <SelectItem key={i.id} value={i.id}>
                {i.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={params.get("source") ?? ALL} onValueChange={(v) => update({ source: v === ALL ? null : v })}>
          <SelectTrigger size="sm" className="w-auto min-w-28" aria-label="Origen">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todo origen</SelectItem>
            {Object.entries(TRANSACTION_SOURCE_LABELS).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {/* `key` reinicia los campos no controlados cuando la URL cambia (p. ej. al limpiar). */}
        <div className="flex items-center gap-1.5">
          <Input
            key={`min-${params.get("min") ?? ""}`}
            type="number"
            min={0}
            inputMode="numeric"
            placeholder="Monto mín."
            aria-label="Monto mínimo"
            className="h-8 w-28"
            defaultValue={params.get("min") ?? ""}
            onBlur={(e) => update({ min: e.target.value || null })}
          />
          <Input
            key={`max-${params.get("max") ?? ""}`}
            type="number"
            min={0}
            inputMode="numeric"
            placeholder="Monto máx."
            aria-label="Monto máximo"
            className="h-8 w-28"
            defaultValue={params.get("max") ?? ""}
            onBlur={(e) => update({ max: e.target.value || null })}
          />
        </div>
        {hasFilters ? (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            <X /> Limpiar
          </Button>
        ) : null}
        <Button variant="outline" size="sm" className="sm:ml-auto" asChild>
          <a href={`/movimientos/exportar?${params.toString()}`} download>
            <Download /> CSV
          </a>
        </Button>
      </div>
    </div>
  );
}

function MultiSelect({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string;
  options: { value: string; label: string; group?: string }[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant={selected.length ? "secondary" : "outline"} size="sm">
          {label}
          {selected.length ? (
            <span className="rounded bg-primary px-1 text-[10px] text-primary-foreground">{selected.length}</span>
          ) : null}
          <ChevronDown className="opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
        {options.map((o, i) => {
          const header = o.group && o.group !== options[i - 1]?.group;
          return (
            <Fragment key={o.value}>
              {header ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>{o.group}</DropdownMenuLabel>
                </>
              ) : null}
              <DropdownMenuCheckboxItem
                checked={selected.includes(o.value)}
                onCheckedChange={() => onToggle(o.value)}
                onSelect={(e) => e.preventDefault()}
              >
                {o.label}
              </DropdownMenuCheckboxItem>
            </Fragment>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
