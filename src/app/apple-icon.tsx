import { ImageResponse } from "next/og";
import { BrandIcon } from "@/components/brand/brand-icon";

/** Ícono al "Agregar a inicio" en iPhone/iPad. Cuadrado: iOS redondea las esquinas solo. */
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(<BrandIcon size={180} glyph={0.58} radius={0} />, size);
}
