/**
 * Genera src/app/favicon.ico con el ícono de la marca (16, 32 y 48 px).
 *
 *   npm run icons:favicon
 *
 * Solo hace falta si cambia el ícono (src/components/brand/brand-icon.tsx). Los
 * demás íconos (PWA, Apple) se generan solos en el build. El .ico guarda las
 * imágenes como PNG, formato que aceptan todos los navegadores actuales.
 */
import { writeFileSync } from "node:fs";
import { ImageResponse } from "next/og";
import { BrandIcon } from "@/components/brand/brand-icon";

const SIZES = [16, 32, 48];

async function png(size: number): Promise<Buffer> {
  const image = new ImageResponse(<BrandIcon size={size} glyph={0.66} radius={0.22} />, { width: size, height: size });
  return Buffer.from(await image.arrayBuffer());
}

/** Contenedor ICO: encabezado (6 bytes) + una entrada de 16 bytes por imagen + los PNG. */
function ico(images: { size: number; data: Buffer }[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reservado
  header.writeUInt16LE(1, 2); // tipo: ícono
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map(({ size, data }) => {
    const e = Buffer.alloc(16);
    e.writeUInt8(size % 256, 0); // ancho (0 = 256)
    e.writeUInt8(size % 256, 1); // alto
    e.writeUInt8(0, 2); // sin paleta
    e.writeUInt8(0, 3); // reservado
    e.writeUInt16LE(1, 4); // planos
    e.writeUInt16LE(32, 6); // bits por píxel
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    return e;
  });
  return Buffer.concat([header, ...entries, ...images.map((i) => i.data)]);
}

async function main() {
  const images = await Promise.all(SIZES.map(async (size) => ({ size, data: await png(size) })));
  const out = "src/app/favicon.ico";
  writeFileSync(out, ico(images));
  console.log(`✓ ${out} (${SIZES.join(", ")} px)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
