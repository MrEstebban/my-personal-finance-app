/**
 * Paleta de series para gráficas (CSS variables definidas en globals.css).
 * Validada para daltonismo con la skill dataviz: orden fijo, nunca ciclar.
 * Más de 6 categorías → agrupar el resto en "Otros" (CHART_OTHER).
 */
export const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
] as const;

export const CHART_OTHER = "var(--chart-other)";
export const CHART_GRID = "var(--chart-grid)";
export const MAX_CATEGORICAL = CHART_COLORS.length;

/** Agrupa las categorías más pequeñas en "Otros" para no superar 6 colores. */
export function topWithOther<T extends { name: string; value: number }>(
  items: T[],
  max = MAX_CATEGORICAL,
): { name: string; value: number; color: string }[] {
  const sorted = [...items].sort((a, b) => b.value - a.value);
  const head = sorted.slice(0, max).map((item, i) => ({ name: item.name, value: item.value, color: CHART_COLORS[i] }));
  const rest = sorted.slice(max).reduce((sum, item) => sum + item.value, 0);
  return rest > 0 ? [...head, { name: "Otros", value: rest, color: CHART_OTHER }] : head;
}
