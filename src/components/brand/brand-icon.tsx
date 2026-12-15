/**
 * Ícono de la marca (billetera blanca sobre el morado principal) para
 * `ImageResponse`: favicon, íconos de la PWA y de Apple. Mismo glifo que el
 * logo de la barra lateral (lucide "wallet").
 */
export const BRAND_PURPLE = "#8847ba";

const WALLET_PATHS = [
  "M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1",
  "M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4",
];

/**
 * @param size lado del ícono en px.
 * @param glyph fracción del lado que ocupa la billetera (las *maskable* necesitan
 *   dejar margen: Android recorta hasta un círculo del 80 %).
 * @param radius fracción del lado para las esquinas (0 = cuadrado; iOS redondea solo).
 */
export function BrandIcon({ size, glyph, radius }: { size: number; glyph: number; radius: number }) {
  const glyphPx = Math.round(size * glyph);
  return (
    <div
      style={{
        width: size,
        height: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: BRAND_PURPLE,
        borderRadius: Math.round(size * radius),
      }}
    >
      <svg
        width={glyphPx}
        height={glyphPx}
        viewBox="0 0 24 24"
        fill="none"
        stroke="#ffffff"
        strokeWidth={size <= 32 ? 2.4 : 2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {WALLET_PATHS.map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
    </div>
  );
}
