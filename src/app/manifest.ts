import type { MetadataRoute } from "next";

/**
 * Manifest de la PWA (/manifest.webmanifest, público en el proxy): permite
 * "instalar" la app en el celular y abrirla sin la barra del navegador.
 * Sin service worker a propósito: no se guardan datos financieros sin conexión.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Mis Finanzas",
    short_name: "Finanzas",
    description: "Finanzas personales: ingresos, gastos, cajitas, CDTs, fondos e inversiones.",
    lang: "es-CO",
    dir: "ltr",
    start_url: "/resumen",
    scope: "/",
    display: "standalone",
    background_color: "#f7f5fa",
    theme_color: "#f7f5fa",
    categories: ["finance"],
    icons: [
      { src: "/icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Movimientos", url: "/movimientos", icons: [{ src: "/icon/192", sizes: "192x192", type: "image/png" }] },
      { name: "Cajitas", url: "/cajitas", icons: [{ src: "/icon/192", sizes: "192x192", type: "image/png" }] },
    ],
  };
}
