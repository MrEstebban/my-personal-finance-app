import { notFound } from "next/navigation";

/**
 * URLs que no corresponden a ninguna página. Sin esta ruta, Next mostraría el
 * 404 raíz (sin barra lateral); así se ve dentro de la app, con la navegación.
 * Las rutas concretas (/login, /api/…, /resumen…) siempre tienen prioridad.
 */
export default function UnknownRoute() {
  notFound();
}
