# 0015. PWA instalable sin service worker

- **Estado:** Aceptada
- **Fecha:** 2026-12-15
- **Relacionadas:** paso 14.2

## Contexto

El usuario registra gastos desde el celular y quiere abrir la app como una aplicación (ícono en la pantalla de inicio,
sin la barra del navegador). Una PWA puede además funcionar sin conexión con un *service worker*, pero eso implica
guardar páginas y datos financieros en el dispositivo y resolver conflictos al volver la conexión.

## Decisión

- La app es **instalable**: `app/manifest.ts` (nombre, `lang` es-CO, inicia en `/resumen`, `display: standalone`,
  atajos) e íconos de la marca generados con `ImageResponse` (32, 192, 512, *maskable* y `apple-icon`), además del
  `favicon.ico`.
- **Sin service worker:** no hay caché sin conexión ni registro de gastos offline.

## Consecuencias

- **Buenas:** experiencia de app en iPhone y Android sin código de sincronización; ningún dato financiero queda guardado
  en el dispositivo fuera de la sesión; nada que invalidar al desplegar.
- **Malas o a vigilar:** sin conexión la app no abre (para registrar sin red queda el bot de Telegram, que encola el
  mensaje en Telegram); la instalación requiere HTTPS (solo en producción).

## Alternativas

- **Service worker con caché y cola offline:** complejidad (sincronización, conflictos, invalidación) y datos sensibles en
  el dispositivo.
- **App nativa:** desproporcionado para un proyecto personal.

## Referencias

`src/app/manifest.ts`, `src/app/icon.tsx`, `src/app/apple-icon.tsx`, `src/app/icons/maskable/route.tsx`,
`src/components/brand/brand-icon.tsx`.
