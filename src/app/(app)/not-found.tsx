import { NotFoundState } from "@/components/not-found-state";

/** `notFound()` dentro de la zona privada (ej. /cajitas/<id> que no existe) y URLs desconocidas ([...ruta]). */
export default function AppNotFound() {
  return <NotFoundState />;
}
