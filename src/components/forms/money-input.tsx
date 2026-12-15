"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Campo de dinero con separador de miles colombiano (6.667.000).
 * El valor real es un number; acepta coma decimal si `decimals` > 0 (USD).
 */
export function MoneyInput({
  value,
  onChange,
  currency = "COP",
  decimals,
  className,
  id,
  placeholder = "0",
  allowNegative = false,
  ...rest
}: {
  value: number | null | undefined;
  onChange: (value: number | undefined) => void;
  currency?: "COP" | "USD";
  decimals?: number;
  allowNegative?: boolean;
} & Omit<React.ComponentProps<"input">, "value" | "onChange" | "type">) {
  const maxDecimals = decimals ?? (currency === "COP" ? 0 : 2);
  const [text, setText] = useState(() => format(value, maxDecimals));

  // Sincroniza cuando el formulario cambia el valor desde fuera (reset).
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    if (parse(text) !== value) setText(format(value, maxDecimals));
  }
  return (
    <div className={cn("relative", className)}>
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
        {currency === "COP" ? "$" : "US$"}
      </span>
      <input
        id={id}
        inputMode={maxDecimals ? "decimal" : allowNegative ? "text" : "numeric"}
        autoComplete="off"
        placeholder={placeholder}
        className={cn(
          "tabular h-9 w-full rounded-lg border border-input bg-background py-1 pr-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/80 aria-invalid:border-destructive dark:bg-input/30",
          currency === "COP" ? "pl-7" : "pl-11",
        )}
        value={text}
        onChange={(e) => {
          const cleaned = clean(e.target.value, maxDecimals, allowNegative);
          setText(cleaned.display);
          onChange(cleaned.value);
        }}
        {...rest}
      />
    </div>
  );
}

function format(value: number | null | undefined, decimals: number): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "";
  return value.toLocaleString("es-CO", { maximumFractionDigits: decimals });
}

function parse(text: string): number | undefined {
  if (!text || text === "-") return undefined;
  const n = Number(text.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : undefined;
}

function clean(raw: string, decimals: number, allowNegative: boolean) {
  const negative = allowNegative && raw.trim().startsWith("-");
  const [intRaw, ...rest] = raw.replace(/[^\d,]/g, "").split(",");
  const intDigits = intRaw.replace(/^0+(?=\d)/, "");
  const decDigits = decimals ? rest.join("").slice(0, decimals) : "";
  const hasComma = decimals > 0 && raw.includes(",");
  const intFormatted = intDigits ? Number(intDigits).toLocaleString("es-CO") : hasComma ? "0" : "";
  const display = `${negative ? "-" : ""}${intFormatted}${hasComma ? `,${decDigits}` : ""}`;
  return { display, value: parse(display) };
}
