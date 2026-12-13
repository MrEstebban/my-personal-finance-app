import { cn } from "@/lib/utils";
import { formatMoney, type CurrencyCode } from "@/lib/money";

/**
 * Muestra un monto. Con `signed`, los positivos van en verde con "+" y los
 * negativos en rojo con "−": el signo acompaña al color (nunca solo color).
 */
export function Amount({
  value,
  currency = "COP",
  signed = false,
  className,
}: {
  value: number;
  currency?: CurrencyCode;
  signed?: boolean;
  className?: string;
}) {
  const tone = signed ? (value > 0 ? "text-income" : value < 0 ? "text-expense" : "") : "";
  const sign = signed && value > 0 ? "+" : signed && value < 0 ? "−" : "";
  return (
    <span className={cn("tabular whitespace-nowrap", tone, className)}>
      {sign}
      {formatMoney(signed ? Math.abs(value) : value, currency)}
    </span>
  );
}
