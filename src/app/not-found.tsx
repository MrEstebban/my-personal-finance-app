import { NotFoundState } from "@/components/not-found-state";

/** 404 fuera de la zona privada (las URLs desconocidas con sesión caen en `(app)/[...ruta]`). */
export default function RootNotFound() {
  return (
    <main className="px-4">
      <NotFoundState />
    </main>
  );
}
