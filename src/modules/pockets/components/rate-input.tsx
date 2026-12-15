"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Campo de tasa en porcentaje (9,25). Acepta coma o punto decimal y
 * entrega un number (o undefined si está vacío).
 */
export function RateInput({
  value,
  onChange,
  className,
  id,
  placeholder = "0,00",
  ...rest
}: {
  value: number | null | undefined;
  onChange: (value: number | undefined) => void;
} & Omit<React.ComponentProps<"input">, "value" | "onChange" | "type">) {
  const [text, setText] = useState(() => format(value));
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    if (parse(text) !== value) setText(format(value));
  }

  return (
    <div className={cn("relative", className)}>
      <input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        placeholder={placeholder}
        className="tabular h-9 w-full rounded-lg border border-input bg-background py-1 pr-12 pl-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive dark:bg-input/30"
        value={text}
        onChange={(e) => {
          const [intPart, ...rest] = e.target.value
            .replace(/\./g, ",")
            .replace(/[^\d,]/g, "")
            .split(",");
          const cleaned = rest.length ? `${intPart || "0"},${rest.join("").slice(0, 4)}` : intPart;
          setText(cleaned);
          onChange(parse(cleaned));
        }}
        {...rest}
      />
      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">
        % E.A.
      </span>
    </div>
  );
}

function format(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "";
  return String(value).replace(".", ",");
}

function parse(text: string): number | undefined {
  if (!text) return undefined;
  const n = Number(text.replace(",", "."));
  return Number.isFinite(n) ? n : undefined;
}
