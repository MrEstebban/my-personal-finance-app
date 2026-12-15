import { ImageResponse } from "next/og";
import { BrandIcon } from "@/components/brand/brand-icon";

/** Íconos de la app: 32 px (pestaña del navegador) y 192/512 px (PWA, ver manifest.ts). */
const SIZES = [32, 192, 512] as const;

export function generateImageMetadata() {
  return SIZES.map((s) => ({ id: String(s), size: { width: s, height: s }, contentType: "image/png" }));
}

export default async function Icon({ id }: { id: Promise<string | number> }) {
  const size = Number(await id);
  return new ImageResponse(<BrandIcon size={size} glyph={0.6} radius={0.22} />, { width: size, height: size });
}
