# 0001. Monolito modular en Next.js con páginas siempre dinámicas

- **Estado:** Aceptada
- **Fecha:** 2026-12-12
- **Relacionadas:** D-1, D-2

## Contexto

La app es de uso personal (un solo usuario), con UI y backend pequeños pero con mucha lógica de dominio (cuentas,
CDTs, fondos, inversiones, bot). Se publica en Vercel y no se quiere mantener infraestructura aparte (API, colas,
servidores). Toda la información es privada y depende de la sesión: no hay páginas públicas que valga la pena cachear.

## Decisión

- Un solo proyecto **Next.js (App Router)** contiene la UI (Server y Client Components), las escrituras (Server
  Actions) y las entradas externas (Route Handlers: webhook de Telegram, cron, exportación CSV).
- La modularidad es **por carpetas de dominio** (`src/modules/<dominio>` con `domain/`, `schemas.ts`, `service.ts`,
  `queries.ts`, `actions.ts`, `components/`), no por servicios desplegados por separado.
- **`cacheComponents` desactivado**: todas las páginas privadas son dinámicas y muestran datos frescos en cada visita.

## Consecuencias

- **Buenas:** un solo despliegue y un solo lenguaje; tipos compartidos de punta a punta; los módulos se pueden mover o
  partir después porque sus contratos son funciones (sección 10 del plan); sin `<Suspense>` obligatorio alrededor de
  cada lectura de cookies ni razonamiento sobre `use cache`.
- **Malas o a vigilar:** cada página consulta la BD en cada visita (aceptable para un usuario); si algún día hubiera
  muchos usuarios, habría que revisar caché y consultas pesadas (p. ej. Tableros). Las dependencias entre módulos se
  controlan por disciplina, no por el compilador (ver el grafo en [ARCHITECTURE.md](../ARCHITECTURE.md#5-módulos)).

## Alternativas

- **Frontend + API separados** (p. ej. SPA + servidor Node): dos despliegues y contratos HTTP que mantener sin
  beneficio para un usuario.
- **`cacheComponents` activo** (plantilla de Next 16): obliga a envolver lecturas de sesión en `<Suspense>` y a
  decidir qué cachear, con beneficio casi nulo en una app 100 % privada.

## Referencias

`next.config.ts`, `src/app/(app)/layout.tsx`, `docs/ARCHITECTURE.md` secciones 3 y 4.
