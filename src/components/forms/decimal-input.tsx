"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Número con decimales sin separador de miles (tasas, cantidades de acciones).
 * Acepta coma o punto como separador decimal: "9,25" y "9.25" valen igual.
 */
export function DecimalInput({
  value,
  onChange,
  maxDecimals = 4,
  allowNegative = false,
  suffix,
  className,
  ...rest
}: {
  value: number | null | undefined;
  onChange: (value: number | null) => void;
  maxDecimals?: number;
  allowNegative?: boolean;
  suffix?: string;
} & Omit<React.ComponentProps<"input">, "value" | "onChange" | "type">) {
  const [text, setText] = useState(() => format(value));
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    if (parse(text) !== (value ?? null)) setText(format(value));
  }

  return (
    <div className={cn("relative", className)}>
      <Input
        inputMode="decimal"
        autoComplete="off"
        className={cn(
          "tabular",
          suffix ? (suffix.length > 2 ? "pr-16" : "pr-8") : undefined,
        )}
        value={text}
        onChange={(e) => {
          const cleaned = clean(e.target.value, maxDecimals, allowNegative);
          setText(cleaned);
          onChange(parse(cleaned));
        }}
        {...rest}
      />
      {suffix ? (
        <span className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm">
          {suffix}
        </span>
      ) : null}
    </div>
  );
}

function format(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "";
  return String(value).replace(".", ",");
}

function parse(text: string): number | null {
  if (!text || text === "-" || text === ",") return null;
  const n = Number(text.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function clean(
  raw: string,
  maxDecimals: number,
  allowNegative: boolean,
): string {
  const negative = allowNegative && raw.trim().startsWith("-");
  const [intPart, ...rest] = raw
    .replace(/\./g, ",")
    .replace(/[^\d,]/g, "")
    .split(",");
  const hasSep = maxDecimals > 0 && rest.length > 0;
  const decimals = rest.join("").slice(0, maxDecimals);
  return `${negative ? "-" : ""}${intPart}${hasSep ? `,${decimals}` : ""}`;
}
