import { ImageResponse } from "next/og";
import { BrandIcon } from "@/components/brand/brand-icon";

/**
 * Ícono "maskable" de la PWA (Android lo recorta en círculo, gota, etc.): fondo
 * a sangre y la billetera dentro de la zona segura (círculo del 80 %). Va
 * aparte de icon.tsx para que el navegador no lo use como favicon.
 */
export const dynamic = "force-static";

export function GET() {
  return new ImageResponse(<BrandIcon size={512} glyph={0.46} radius={0} />, { width: 512, height: 512 });
}
