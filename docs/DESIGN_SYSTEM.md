# Sistema de diseño de Mis Finanzas

> Cómo se ve la app y por qué: paleta, tokens, tipografía, formatos, componentes y, sobre todo, las reglas de las
> gráficas. Resume las decisiones D-17 (sistema visual) y D-18 (navegación) del
> [plan de desarrollo](DEVELOPMENT_PLAN.md) y los resultados de los pasos 14.2 (íconos), 14.4 (accesibilidad), 18.5 a
> 18.7 (tarjetas) y 19.4 a 19.6 (préstamos). Para la estructura del código ver [ARCHITECTURE.md](ARCHITECTURE.md).
>
> Fuente de verdad: `src/app/globals.css` (tokens), `src/components/charts/*` (gráficas), `src/components/ui/*`
> (shadcn/ui), `src/lib/money.ts` y `src/lib/dates.ts` (formatos). Si este documento y el código no coinciden, manda el
> código: corrige este archivo.

## Índice

1. [Principios visuales](#1-principios-visuales)
2. [Color](#2-color)
3. [Tipografía, espaciado, radios y sombras](#3-tipografía-espaciado-radios-y-sombras)
4. [Formatos de cifras y fechas](#4-formatos-de-cifras-y-fechas)
5. [Componentes](#5-componentes)
6. [Gráficas](#6-gráficas)
7. [Navegación y layout responsive](#7-navegación-y-layout-responsive)
8. [Accesibilidad](#8-accesibilidad)
9. [Modo oscuro](#9-modo-oscuro)
10. [Marca e íconos de la app](#10-marca-e-íconos-de-la-app)
11. [Reglas para contribuir](#11-reglas-para-contribuir)

---

## 1. Principios visuales

- **Claridad antes que decoración.** Superficies planas (tarjetas con un borde tenue, casi sin sombras), un solo color
  de acción (el morado de la marca) y texto secundario en gris. Lo importante de cada pantalla es una cifra.
- **Cifras legibles.** Los montos usan dígitos tabulares (clase `.tabular`), separador de miles colombiano
  (`$ 6.667.000`), sin decimales en pesos y sin partirse en dos líneas (`whitespace-nowrap`).
- **Nunca solo color.** Todo lo que se comunica con color también se dice con texto, signo o ícono: montos con
  `+`/`−`, estados con ícono y palabra, gráficas con leyenda, tooltip, lista de valores o tabla.
- **Consistencia claro/oscuro.** Toda la UI usa tokens (`bg-card`, `text-muted-foreground`, `var(--chart-1)`…), nunca
  colores fijos; cada token tiene su valor en ambos modos y los pares de texto pasan 4,5:1 en los dos.
- **Español de Colombia en todo.** `lang="es-CO"`, formatos de `Intl` con `es-CO`, textos en tuteo ("Registra…",
  "Elige una cuenta").

## 2. Color

### 2.1 Paleta de marca

| Rol | Color | Dónde se usa |
|---|---|---|
| Principal | `#8847BA` | `--primary` (claro): botones, enlaces, foco, ítem activo; serie 1 de gráficas; íconos |
| Secundario | `#2D2327` | Texto (`--foreground` claro), barra lateral (claro), superficie de tarjetas en oscuro |
| Terciario | `#9BB1FF` | Anillo de foco en la barra lateral (`--sidebar-ring`), mancha decorativa del login |
| Cuaternario | `#BFD7FF` | Fondo de las barras de progreso (meta de cajitas, plazo de CDTs) con `bg-quaternary/50` |

Las cuatro están en `:root` como `--brand-primary`, `--brand-secondary`, `--tertiary` y `--quaternary` (iguales en
ambos modos). En `@theme inline` se exponen como utilidades `tertiary`, `quaternary` y `brand-secondary` (esta última
sin uso hoy); `--brand-primary` no tiene utilidad: en componentes se usa `primary`.

### 2.2 Tokens

Valores copiados de `src/app/globals.css`. El modo oscuro solo redefine lo que cambia (clase `.dark`). Cada token
`--x` se usa con las utilidades de Tailwind `bg-x`, `text-x`, `border-x`, `ring-x`… gracias a `@theme inline`.

| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| `--background` | `#f7f5fa` | `#1c1619` | Fondo de la página y del header; `theme-color` del navegador |
| `--foreground` | `#2d2327` | `#f2ecf5` | Texto principal |
| `--card` | `#ffffff` | `#2d2327` | Tarjetas, barra inferior del celular; trazo que separa segmentos de la dona |
| `--card-foreground` | `#2d2327` | `#f2ecf5` | Texto sobre tarjetas |
| `--popover` | `#ffffff` | `#2d2327` | Menús, selects, diálogos, paneles, tooltip de gráficas, toasts |
| `--popover-foreground` | `#2d2327` | `#f2ecf5` | Texto sobre popovers |
| `--primary` | `#8847ba` | `#ae84dd` | Botón principal, enlaces, ítem activo, progreso, botón flotante |
| `--primary-foreground` | `#ffffff` | `#1c1619` | Texto sobre `primary` |
| `--secondary` | `#eef3ff` | `#3a3036` | Botón y badge `secondary`, StatCard `neutral`, badge de traslados |
| `--secondary-foreground` | `#2d2327` | `#f2ecf5` | Texto sobre `secondary` |
| `--muted` | `#f1eef5` | `#382d33` | Esqueletos, hover de `ghost`/`outline`, control segmentado, cursor de barras |
| `--muted-foreground` | `#6b6470` | `#b5aab9` | Texto secundario, descripciones, ejes y leyendas de gráficas |
| `--accent` | `#f1e9f8` | `#3e2f4a` | StatCard `primary`, ícono de estados vacíos y 404, aviso de TRM, "Más" activo |
| `--accent-foreground` | `#5e2f86` | `#e4d3f3` | Texto e ícono sobre `accent` |
| `--destructive` | `#c2363a` | `#ef7a7a` | Botón/badge `destructive`, errores de campos, pantalla de error |
| `--border` | `#e6e1ec` | `rgb(255 255 255 / 0.1)` | Bordes (aplicado a todo con `* { border-border }`) |
| `--input` | `#ddd6e5` | `rgb(255 255 255 / 0.15)` | Borde de inputs y selects; fondo de inputs en oscuro (al 30 %) |
| `--ring` | `#8847ba` | `#ae84dd` | Foco: contorno y anillo (`* { outline-ring }`, `ring-ring/80`) |
| `--income` | `#0f7a52` | `#3ccf95` | Texto de montos positivos / ingresos (siempre con `+` o ícono) |
| `--expense` | `#c2363a` | `#f08a8a` | Texto de montos negativos / gastos (siempre con `−` o ícono) |
| `--chart-1` … `--chart-6` | ver [6.1](#61-paleta-categórica) | ver 6.1 | Series de gráficas, en orden fijo |
| `--chart-other` | `#a29aa8` | `#7d7280` | "Otros" y período anterior en gráficas |
| `--chart-grid` | `#ece8f0` | `#3a3036` | Rejilla y línea del eje X de gráficas |
| `--radius` | `0.75rem` | (igual) | Base de los radios (sección 3.3) |
| `--sidebar` | `#2d2327` | `#161114` | Fondo de la barra lateral y del panel del login |
| `--sidebar-foreground` | `#efe8f3` | `#efe8f3` | Texto de la barra lateral (ítems inactivos al 75 %, saludo al 60 %) |
| `--sidebar-primary` | `#8847ba` | `#ae84dd` | Ítem activo y logo de la barra lateral |
| `--sidebar-primary-foreground` | `#ffffff` | `#1c1619` | Texto del ítem activo |
| `--sidebar-accent` | `rgb(255 255 255 / 0.08)` | `rgb(255 255 255 / 0.06)` | Hover de ítems de la barra lateral |
| `--sidebar-accent-foreground` | `#ffffff` | `#ffffff` | Texto en hover |
| `--sidebar-border` | `rgb(255 255 255 / 0.1)` | `rgb(255 255 255 / 0.08)` | Bordes de la barra lateral |
| `--sidebar-ring` | `#9bb1ff` | `#9bb1ff` | Foco dentro de la barra lateral (reemplaza a `--ring` ahí) |

### 2.3 Colores semánticos

| Significado | Texto (montos, badges) | En gráficas | Regla |
|---|---|---|---|
| Ingreso / positivo | `--income` (verde) | `--chart-1` (morado) | Con `+` o ícono `TrendingUp` |
| Gasto / negativo | `--expense` (rojo) | `--chart-3` (naranja) | Con `−` o ícono `TrendingDown` |
| Destructivo / error | `--destructive` | — | Botón con fondo al 10 % + texto; confirmar antes |
| Neutro (traslados) | `secondary` | — | Badge gris |

- En texto, verde/rojo es la convención esperada y siempre va con signo, así que no depende del color. En gráficas,
  donde el color es la clave principal, se usa **morado vs naranja** (seguros para daltonismo), nunca verde vs rojo.
- Las diferencias "mejor/peor" que dependen del contexto (p. ej. que suba un gasto) van en color **neutro** con flecha y
  signo (`DiffCell` de la comparación por categoría, `versus()` de las tarjetas del Resumen).
- Colores de **categorías y entidades**: los elige el usuario (por defecto, colores de la paleta y de cada banco, en
  `modules/onboarding/defaults.ts`; gris `#a29aa8` si no hay). Se usan solo como acento (ícono de categoría con fondo
  al ~13 %, punto de color de la entidad), nunca para comunicar un valor ni en las series de las gráficas.

### 2.4 Contraste

Razones WCAG 2.x calculadas sobre los tokens de `globals.css` (los colores con transparencia se componen sobre el fondo
indicado). Texto normal: mínimo 4,5:1. Elementos no textuales (foco, marcas de gráficas): mínimo 3:1.

| Par | Claro | Oscuro |
|---|---|---|
| `foreground` / `background` | 14,04:1 | 15,36:1 |
| `card-foreground` / `card` | 15,20:1 | 13,10:1 |
| `muted-foreground` / `background` | 5,27:1 | 7,99:1 |
| `muted-foreground` / `card` | 5,70:1 | 6,82:1 |
| `muted-foreground` / `muted` | 4,97:1 | 5,92:1 |
| `primary` (texto) / `card` | 5,74:1 | 5,17:1 |
| `primary` (texto) / `background` | 5,30:1 | 6,06:1 |
| `primary-foreground` / `primary` | 5,74:1 | 6,06:1 |
| `secondary-foreground` / `secondary` | 13,68:1 | 10,93:1 |
| `accent-foreground` / `accent` | 7,97:1 | 8,72:1 |
| `destructive` / `card` | 5,41:1 | 5,60:1 |
| `destructive` / su fondo al 10 % (botón, badge) | 4,66:1 | 4,78:1 |
| `income` / `card` | 5,35:1 | 7,64:1 |
| `income` / `background` | 4,94:1 | 8,96:1 |
| `income` / su fondo al 10 % (badge, StatCard) | 4,66:1 | 6,36:1 |
| `expense` / `card` | 5,41:1 | 6,30:1 |
| `expense` / `background` | 5,00:1 | 7,39:1 |
| `expense` / su fondo al 10 % | 4,66:1 | 5,29:1 |
| `sidebar-foreground` / `sidebar` | 12,67:1 | 15,57:1 |
| `sidebar-foreground` al 75 % (ítems) / `sidebar` | 7,76:1 | 9,04:1 |
| `sidebar-foreground` al 60 % (saludo) / `sidebar` | 5,51:1 | 6,15:1 |
| `sidebar-primary-foreground` / `sidebar-primary` | 5,74:1 | 6,06:1 |
| Foco: `ring` sólido (contorno 2 px) / `background` | 5,30:1 | 6,06:1 |
| Foco: `ring` sólido / `card` | 5,74:1 | 5,17:1 |
| Foco: `ring/80` (anillo shadcn) / `background` | 3,64:1 | 4,33:1 |
| Foco: `ring/80` / `card` | 3,85:1 | 3,84:1 |
| Foco: `ring/50` (valor anterior, no usar) / `card` | 2,18:1 | 2,34:1 |
| Foco: `sidebar-ring` / `sidebar` | 7,33:1 | 9,01:1 |

El contraste de las series de gráficas está en [6.1](#61-paleta-categórica). Historia: en el paso 14.4 el `--primary`
oscuro pasó de `#a374d6` (4,36:1 sobre las tarjetas) a `#ae84dd` (5,17:1), y el anillo de shadcn de `ring/50` a
`ring/80`.

## 3. Tipografía, espaciado, radios y sombras

### 3.1 Tipografía

- **Fuentes** (`src/app/layout.tsx`, `next/font/google`): **Geist** como `--font-sans` (todo el texto;
  `--font-heading` apunta a la misma) y **Geist Mono** como `--font-mono` (solo códigos: secreto de 2FA, códigos de
  respaldo, código de vinculación de Telegram). `antialiased` en `<html>`.
- **Cifras**: `.tabular` (`font-variant-numeric: tabular-nums`, en `@layer utilities`) en toda cifra de tablas, KPIs,
  tooltips, listas de la dona e inputs de dinero.
- **Escala usada** (Tailwind por defecto):

| Clase | Uso |
|---|---|
| `text-3xl` | Lema del login; código de vinculación de Telegram |
| `text-2xl font-semibold tracking-tight` | Título de página (`PageHeader`, `h1`) |
| `text-xl font-semibold` | Título de error y 404; cifras grandes de Tableros e Inversiones |
| `text-lg font-semibold tracking-tight` | Valor de `StatCard` |
| `text-base font-medium` | `CardTitle`; valor central de la dona (`font-semibold`) |
| `text-sm` | Texto base de la UI (tarjetas, tablas, botones, formularios) |
| `text-xs` | Etiquetas de KPI, ayudas, encabezados de tabla, leyendas, tooltips, badges |
| `text-[11px]` | Ejes de gráficas (`fontSize: 11`) y etiquetas de la barra inferior del celular |

- Pesos: `font-medium` para etiquetas y botones, `font-semibold` para títulos y cifras protagonistas.

### 3.2 Espaciado

- Contenedor principal: `max-w-7xl`, `px-4` (celular) / `lg:px-8`, `pt-6`; abajo `pb-28` en celular (deja libre la barra
  inferior y el botón flotante) y `lg:pb-10` en escritorio.
- Entre bloques de una página: `mb-6`; rejillas de KPIs `gap-4`, rejillas de paneles `gap-6`.
- Tarjetas: relleno `--card-spacing` = `--spacing(4)` (16 px), o 12 px con `size="sm"`.
- Formularios: `Field` con `gap-1.5` entre etiqueta, control y ayuda.

### 3.3 Radios

`--radius` = `0.75rem` (12 px); el resto se deriva en `@theme inline`:

| Token | Valor | Uso principal |
|---|---|---|
| `rounded-sm` | 0,6 × radius (7,2 px) | Claves de color de leyendas |
| `rounded-md` | 0,8 × radius (9,6 px) | Ítems de menú/select, pestañas, esqueletos |
| `rounded-lg` | radius (12 px) | Botones, inputs, selects, ítems de navegación, avisos, tooltip de gráficas |
| `rounded-xl` | 1,4 × radius (16,8 px) | Tarjetas, diálogos, ícono de `StatCard`, logo |
| `rounded-2xl` | 1,8 × radius (21,6 px) | Ícono de estados vacíos/error/404, panel inferior "Más" |
| `rounded-4xl` | 2,6 × radius (31,2 px) | Badges (píldora) |
| `rounded-full` | — | Botón flotante, barras de progreso, puntos de color |

En gráficas el radio es fijo en px: 4 px en la punta de las barras.

### 3.4 Sombras y bordes

Casi no hay sombras: las tarjetas y diálogos se separan con `ring-1 ring-foreground/10`. Sombras en uso:
`shadow-md` (tooltip de gráficas, popover de selects), `shadow-lg` (panel lateral/inferior y botón flotante, este con
`shadow-primary/30`), `shadow-sm` (opción activa del control segmentado de Tableros).

## 4. Formatos de cifras y fechas

Todo formato sale de `src/lib/money.ts` y `src/lib/dates.ts`; no uses `toLocaleString` suelto en componentes (salvo los
ticks en % de los ejes, ver abajo). Ejemplos obtenidos ejecutando las funciones reales (Node 24, ICU incluido):

### 4.1 Dinero

| Llamada | Resultado | Notas |
|---|---|---|
| `formatMoney(6667000)` | `$ 6.667.000` | COP sin decimales |
| `formatMoney(1234.56)` | `$ 1.235` | COP redondea al peso |
| `formatMoney(1234.5, "USD")` | `US$ 1.234,50` | USD con 2 decimales |
| `formatMoney(-25000)` | `-$ 25.000` | Guion normal; en la UI los negativos se muestran con `<Amount signed>` |
| `formatMoneyCompact(1500000)` | `$1,5 M` | Ejes y valores centrales; máximo 1 decimal, sin espacio tras `$` |
| `formatMoneyCompact(850000)` | `$850 k` | |
| `formatMoneyCompact(8000)` | `$8 k` | Siempre "k" minúscula (ver abajo) |
| `formatMoneyCompact(-2300000)` | `-$2,3 M` | |
| `formatMoneyCompact(1250000000)` | `$1250 M` | `Intl` en es-CO no abrevia "mil millones" |
| `formatMoneyCompact(0)` | `$ 0` | El cero sí lleva espacio |
| `formatMoneyCompact(12500, "USD")` | `US$12,5 k` | |
| `<Amount value={250000} signed />` | `+$ 250.000` | Verde (`text-income`) |
| `<Amount value={-85000} signed />` | `−$ 85.000` | Signo menos tipográfico (U+2212), rojo (`text-expense`) |
| `<Amount value={0} signed />` | `$ 0` | Sin signo ni color |

- `formatMoney` y `formatMoneyCompact` reemplazan el espacio duro de `Intl` por un espacio normal; `Amount` evita el
  salto de línea con `whitespace-nowrap`.
- `formatMoneyCompact` escribe **siempre "k"** para miles: los datos de `Intl` en es-CO dan "8 K" pero "16 k", y un
  mismo eje mezclaba las dos (corregido en el paso 18.7; prueba en `money.test.ts`).
- `<Amount>` sin `signed` muestra el valor tal cual (sin color). Usa `signed` cuando el signo importa (neto, saldo de un
  movimiento, rendimientos); no lo uses para totales que siempre son positivos.
- Entrada de dinero: `MoneyInput` muestra miles con punto mientras se escribe (`6.667.000`), prefijo `$` o `US$`, y
  coma decimal solo en USD. Texto libre (bot de Telegram, registro rápido): `parseAmountText` entiende `1,5M`
  (1.500.000), `2 palos` (2.000.000), `25k` (25.000), `25 mil`, `$ 6.667.000`.

### 4.2 Porcentajes y números

| Llamada | Resultado | Uso |
|---|---|---|
| `formatPct(9.25)` | `9,25 %` | Tasas E.A. (2 decimales por defecto, siempre fijos) |
| `formatPct(12.345, 1)` | `12,3 %` | Tasa de ahorro, partes de la dona |
| `formatPct(12, 0)` | `12 %` | Variaciones |
| `formatPct(-0.5)` | `-0,50 %` | |
| Tick de eje en % | `9,5 %`, `12 %` | `v.toLocaleString("es-CO") + " %"` (sin decimales fijos) |
| `formatNumber(1234.5678)` | `1.234,57` | Cantidades (acciones), máximo 2 decimales |

Siempre con espacio antes de `%`. Las variaciones llevan signo explícito: `versus()` devuelve `+12 % vs nov de 26` o
`−20 % vs nov de 26`; `versusPoints()` devuelve `+5,3 pts vs nov de 26`.

### 4.3 Fechas y meses

Las fechas de negocio son strings `AAAA-MM-DD` (zona `America/Bogota`, ver ARCHITECTURE.md §8).

| Llamada | Resultado | Uso |
|---|---|---|
| `formatDate("2026-12-15")` | `15/12/2026` | Tablas, listas, metas |
| `formatDateLong("2026-12-15")` | `15 de diciembre de 2026` | Textos y confirmaciones |
| `formatMonth("2026-12")` | `diciembre de 2026` | Filas de tablas (capitalizado) y `aria-label` |
| `monthTitle("2026-12")` | `Diciembre de 2026` | Títulos y selector de mes |
| `formatMonthShort("2026-12")` | `dic de 26` | Ejes de gráficas, tooltips, comparaciones |
| `formatMonthShort("2026-09")` | `sept de 26` | |

`formatMonthShort` quita el punto de la abreviatura; el texto exacto depende de los datos de idioma (ICU) del motor.

## 5. Componentes

Base: **shadcn/ui** estilo `radix-nova`, color base `neutral`, variables CSS, íconos lucide (`components.json`). Los
componentes de `src/components/ui/*` se pueden ajustar (ya se hizo: foco `ring-ring/80`, "Cerrar" en español); los
propios de la app están en `src/components/*`.

### 5.1 Botones (`ui/button.tsx`)

| Variante | Aspecto | Cuándo |
|---|---|---|
| `default` | Fondo `primary`, texto blanco | La acción principal (una por bloque): "Registrar", "Guardar" |
| `outline` | Borde, fondo `background` | Acciones secundarias, navegación entre períodos, "Ir al resumen" |
| `secondary` | Fondo `secondary` | Acciones alternativas de peso medio |
| `ghost` | Sin fondo hasta el hover | Acciones de fila y de solo ícono (editar, archivar), "Ver todos" |
| `destructive` | `destructive` al 10 % + texto | Borrar, revertir, archivar; siempre tras `ConfirmAction` |
| `link` | Texto `primary` subrayado al hover | Acciones dentro de un texto |

Tamaños: `xs` (24 px), `sm` (28 px), `default` (32 px), `lg` (36 px; botón "Registrar" del header) e `icon`,
`icon-xs`, `icon-sm`, `icon-lg`. Los de solo ícono **siempre** llevan `aria-label`. Para enlaces con aspecto de botón:
`<Button asChild><Link …/></Button>`. Deshabilitado: `opacity-50`; durante una acción el texto cambia
("Procesando…").

### 5.2 Tarjetas, StatCard y Amount

- **`Card`** (`CardHeader` → `CardTitle` + `CardDescription`, `CardContent`, `CardFooter`): contenedor de toda
  sección. La descripción explica qué incluye la cifra ("Últimos 12 meses (sin rendimientos, impuestos ni
  traslados)").
- **`StatCard`** (`components/stat-card.tsx`): KPI con etiqueta (`text-xs`), valor protagonista (`text-lg`,
  `tabular`), ícono lucide en un cuadro de 40 px y `hint` opcional. `tone`: `primary` (accent), `income`, `expense`
  (fondo al 10 % del color) o `neutral` (secondary). El tono es redundante con la etiqueta y el ícono.
- **`Amount`** (`components/amount.tsx`): ver 4.1. Es la única forma de pintar un monto con color.

### 5.3 Badges de estado (`ui/badge.tsx`)

Píldoras `text-xs`. Variantes: `default` (primary, para lo que pide atención: "Vencido — pendiente por liquidar"),
`secondary` ("Predeterminada", "Vigente" en tasas, "Esta sesión", "En pausa"), `outline` ("Vence pronto", "Sin tasa",
"Programada", perfil de riesgo) y `destructive`. Tipos de movimiento: `outline` con `bg-income/10 text-income`
(ingreso, rendimiento), `bg-expense/10 text-expense` (gasto, impuesto, comisión) o `secondary` (traslados). Regla:
**el estado se lee en el texto** y, cuando es un estado de tiempo o riesgo, también con ícono (`CdtStatusBadge`,
`RiskBadge`, `StatementStatusBadge`, `LoanStatusBadge`, `InstallmentStatusBadge`), nunca solo con el color.

**Estado de pago de un extracto** (`StatementStatusBadge` en `modules/cards/components/card-status.tsx`; textos en
`STATEMENT_STATUS_LABELS`): siempre ícono lucide + palabra, en las tarjetas de Tarjetas, el detalle y la tabla de
extractos.

| Estado | Texto | Ícono | Variante |
|---|---|---|---|
| `OVERDUE` | "Vencido" | `AlertTriangle` | `destructive` |
| `PENDING` | "Pendiente" | `Clock` | `outline` |
| `PARTIAL` | "Pago parcial" | `CircleDashed` | `outline` |
| `MINIMUM_COVERED` | "Mínimo cubierto" | `ShieldCheck` | `secondary` |
| `PAID` | "Pagado" | `CheckCircle2` | `secondary` |
| `NOTHING_DUE` | "Sin saldo por pagar" | `CheckCircle2` | `secondary` |

Un extracto que aún no se ha cerrado lleva además la insignia **"Estimado"** (`EstimatedBadge`: `outline`, ícono
`CircleDot`, `title` "El extracto se cierra al pagar o al registrar los datos del banco"). En Movimientos, la tarjeta
usada va como insignia `outline` junto a la cuenta (`CardBadge` en `transactions-table.tsx`): ícono `CreditCard`
(`aria-hidden`), "Tarjeta " solo para lectores de pantalla (`sr-only`) y "•••• 4321" (o el nombre, si no tiene
últimos 4 dígitos), con `title` "Con la tarjeta …".

**Estado de un préstamo** (`LoanStatusBadge` en `modules/loans/components/loan-status.tsx`; textos en
`loanStatusLabel` de `modules/loans/domain/labels.ts`): ícono lucide + palabra, en las tablas de Préstamos y en el
encabezado del detalle. El cierre sin pagar se nombra según quién debía.

| Estado | Texto | Ícono | Variante |
|---|---|---|---|
| `CURRENT` | "Al día" | `Clock` | `outline` |
| `OVERDUE` | "Atrasado" | `AlertTriangle` | `destructive` |
| `SETTLED` | "Saldado" | `CheckCircle2` | `secondary` |
| `WRITTEN_OFF` | "Dado por perdido" (me deben) / "Perdonada" (debo) | `Ban` | `secondary` |

**Estado de una cuota** de un préstamo en cuotas fijas (`InstallmentStatusBadge`, mismo archivo; textos en
`INSTALLMENT_STATUS_LABELS`), en la tabla "Cuotas" del detalle:

| Estado | Texto | Ícono | Variante |
|---|---|---|---|
| `PAID` | "Pagada" | `CheckCircle2` | `secondary` |
| `PARTIAL` | "Parcial" | `CircleDashed` | `outline` |
| `PENDING` | "Pendiente" | `Clock` | `outline` |
| `OVERDUE` | "Vencida" | `AlertTriangle` | `destructive` |

Los íconos repiten el significado de los del extracto (`Clock` pendiente, `CircleDashed` parcial, `CheckCircle2`
pagado, `AlertTriangle` vencido). Un periodo de intereses causado que aún no tiene su movimiento lleva la insignia
`outline` **"Por registrar"** en la tabla "Intereses causados".

### 5.4 Estados vacíos, carga, error y 404

- **`EmptyState`**: ícono en cuadro `accent` de 48 px, título ("Aún no tienes cajitas"), descripción corta y una
  acción. Dentro de una tarjeta de gráfica basta un párrafo `text-sm text-muted-foreground` que diga qué hacer
  ("Registra ingresos y gastos para ver cómo van mes a mes").
- **Carga** (`(app)/loading.tsx`): esqueletos (`Skeleton`, `bg-muted animate-pulse`) con la forma de la página,
  `role="status"`, `aria-busy` y "Cargando…" para lectores de pantalla.
- **Error** (`ErrorFallback`): `role="alert"`, ícono en `destructive/10`, "Algo salió mal", **Reintentar** (default) +
  "Ir al resumen" (outline) y el código del error (`digest`), nunca el mensaje interno.
- **404** (`NotFoundState`): "No encontramos esta página" con ícono en `accent` y "Ir al resumen", dentro de la
  navegación de la app.
- **`ComingSoon`**: página temporal de secciones sin construir.

### 5.5 Diálogos y confirmaciones

- **`Dialog`** para formularios (registro rápido, crear/editar): título, descripción de una línea, contenido con
  scroll si no cabe (`max-h-[92dvh] overflow-y-auto`). Botón de cerrar con texto accesible "Cerrar".
- **`ConfirmAction`** (`AlertDialog`) antes de toda acción destructiva: título en pregunta, descripción de la
  consecuencia, "Cancelar" + acción (`destructive` por defecto), "Procesando…" mientras corre, toast de éxito o
  error.
- **`Sheet`**: menú "Más" del celular (desde abajo, `rounded-t-2xl`).
- **Elegir entre opciones con monto** ("Pagar tarjeta", `modules/cards/components/pay-card-dialog.tsx`): la
  descripción dice la situación ("Debes $ X. Extracto del …, fecha límite …") y por qué el pago no es un gasto; las
  opciones son un `RadioGroup` (`aria-label="Tipo de pago"`) de filas con borde: nombre, una pista corta y el **monto
  a la derecha** (`Amount`). Las que no aplican quedan **deshabilitadas con el motivo en texto** en lugar de la pista
  ("Aún no hay extracto", "Registra el mínimo del extracto", "Ya está cubierto", "El extracto ya está pagado"); la
  elegida, con borde `primary` y fondo `accent/50`. Elegir una opción prellena el monto, que sigue siendo editable.
- **Aviso en vivo antes de confirmar**: si lo escrito tiene una consecuencia (un abono por debajo del mínimo), aparece
  debajo de los campos el mismo aviso que daría el servidor (`checkPayment`), en un bloque `bg-accent` con ícono
  `TriangleAlert` y `role="status"`. Avisa, no bloquea.
- **Elegir entre dos lados** ("Nuevo préstamo", `modules/loans/components/loan-form-dialog.tsx`): el mismo patrón de
  filas con borde en un `RadioGroup` (`aria-label="Tipo de préstamo"`), en dos columnas: "Presté" / "Me deben" y "Me
  prestaron" / "Debo" (título + pista). Al cambiar de lado cambian las etiquetas de los campos ("¿A quién?" /
  "¿Quién te prestó?", "Sale de la cuenta" / "Llega a la cuenta").
- **Reparto antes de guardar** (`LoanPaymentDialog` en `modules/loans/components/loan-dialogs.tsx`): la descripción
  dice cuánto se debe ("Te debe **$ X** (incluye $ Y de intereses). Cada abono paga primero los intereses pendientes y
  luego el capital."); un botón `outline` `sm` **"Saldar todo ($ X)"** llena el monto; y, mientras se escribe, un
  bloque `bg-muted/50 p-3 text-sm` con `aria-live="polite"` muestra **"A intereses: $ X · a capital: $ Y"**
  (`splitPayment`, montos en `font-medium`), "Supera lo que se debe en $ Z." en `text-destructive` si se pasa, y la
  nota `text-xs text-muted-foreground` "Con lo que se debe hoy; con una fecha pasada puede variar.". El toast de
  éxito repite el reparto **real** que calculó el servidor ("Abono registrado: $ X a intereses y $ Y a capital") con
  "Deshacer". La vista previa de las condiciones de un préstamo (interés del primer mes o las cuotas y los intereses
  en total) usa el mismo bloque.
- **Cerrar sin pagar** ("Dar por perdido" / "Me la perdonaron"): diálogo con la consecuencia en la descripción (en qué
  categoría queda el gasto o el ingreso y que "Se puede deshacer"), fecha y nota, y el botón de enviar en variante
  `destructive` ("Dar por perdido" / "Cerrar la deuda"). Como se puede deshacer desde el menú ("Deshacer cierre"), no
  pasa por `ConfirmAction`; eliminar el préstamo sí.

### 5.6 Formularios

- **`Field`** (`components/forms/field.tsx`): `Label` asociado (`htmlFor`) + control + error (`role="alert"`,
  `text-destructive`) o ayuda (`text-muted-foreground`). Todo control va dentro de un `Field` o tiene `aria-label`.
- **`MoneyInput`** (dinero, 4.1), **`DecimalInput`** (tasas y cantidades: acepta `9,25` y `9.25`, sufijo opcional),
  **`AccountSelect`** / **`CategorySelect`** (`entity-selects.tsx`: agrupados por tipo, con ícono de categoría) e
  **`InstitutionSelect`** (punto de color + nombre, opción "Sin entidad").
- Campos inválidos: `aria-invalid` (borde `destructive`). Selección de tipo de movimiento o dinero inicial:
  `role="radiogroup"` con `aria-label`; tipo de pago de una tarjeta: `RadioGroup` de shadcn (5.5). Vistas previas
  calculadas (interés de un CDT, liquidación, operación): `aria-live="polite"`.
- Últimos 4 dígitos de una tarjeta: `Input` con `inputMode="numeric"`, `maxLength={4}`, `autoComplete="off"` y solo
  dígitos; el diálogo dice qué se guarda y qué nunca (número completo, vencimiento, código de seguridad).
- Grupos de campos relacionados: `<fieldset>` con borde y `<legend>` (las **Condiciones** de un préstamo). Los campos
  que dependen de otro aparecen solo cuando aplican ("Interés" con tasa > 0; "Número de cuotas" y "Primera cuota" con
  cuotas fijas; si no, "Fecha esperada de pago (opcional)"), y la ayuda dice el valor por defecto ("0 si es sin
  interés", "Por defecto, el día del préstamo"). La tasa mensual usa `DecimalInput` con sufijo "% mensual".
- Opción que cambia el formulario: `Switch` con `Label` y una línea de ayuda que dice la consecuencia ("Ya existía (no
  mover dinero)": "El monto entra como saldo inicial…"); al activarla desaparece el campo de cuenta.

### 5.7 Avisos (toasts)

`sonner` (`ui/sonner.tsx`), arriba al centro, `richColors`, colores de `popover`, íconos lucide por tipo. Se usan
`toast.success` (acción completada) y `toast.error` (mensaje del servidor en español); `toast.info` solo para efectos
secundarios (recurrentes pausados) y `toast.warning` para un aviso del servidor después de guardar (abono por debajo
del mínimo). Una acción que se puede revertir lleva el botón **"Deshacer"** en el toast (`action`): el pago de una
tarjeta ("Pago de $ X registrado" → "Pago deshecho"), el abono a un préstamo ("Abono registrado: $ X a intereses y $ Y
a capital") y prestar o recibir más ("Préstamo actualizado"), que se deshacen borrando el movimiento ("Movimiento
deshecho"). Avisos persistentes dentro de la página: bloque
`bg-accent text-accent-foreground` con ícono y `role="status"` (ej. `MissingRateNote`, TRM faltante); si es una
alerta, `bg-destructive/10 text-destructive` (extractos vencidos en el widget "Tarjetas", préstamos atrasados en el
widget "Préstamos").

### 5.8 Íconos

- **lucide-react** en todo. Tamaño por defecto 16 px (`size-4`) en botones; 20 px en navegación y StatCard; 24 px en
  estados vacíos. Si el ícono acompaña un texto que ya lo dice, `aria-hidden`.
- **Íconos de categoría** (`category-icon.tsx`): mapa de 23 claves guardadas en BD (`shopping-cart`, `utensils`…) a
  componentes lucide, con nombre en español en `CATEGORY_ICON_LABELS` (para `aria-label` y `title` del selector).
  `CategoryIcon` los pinta en un cuadro de 28 px con el color de la categoría al ~13 % de fondo; `tag` si no hay
  ícono. Para agregar uno: súmalo a ambos mapas.

### 5.9 Deudas y préstamos

Una deuda se muestra como **etiqueta en texto + monto sin signo**, no como un saldo negativo en rojo:

- **"Debes"** encima de `<Amount value={deuda} />` (sin `signed`, sin color), o **"Saldo a favor"** si la tarjeta
  tiene saldo positivo. Así en la tarjeta de Tarjetas (`CreditCardTile` en `modules/cards/components/card-tiles.tsx`,
  `text-2xl`), en el detalle (`StatCard` "Debes" con tono `expense`, o "Saldo a favor" con `income`), en los
  encabezados de Tarjetas y Cuentas ("Debes $ X en tarjetas de crédito"; `StatCard` "Deuda total" en Tarjetas) y en el
  diálogo de pago ("Debes **$ X**."). Las filas compactas dicen "de deuda" debajo del monto.
- **Cupo usado** (`CreditLimitBar`): barra `Progress` (`h-2`, fondo `bg-quaternary/50`) con el texto
  "Disponible $ X" a la izquierda y "45 % de $ Y" a la derecha, y `aria-label` "Cupo usado: …". Si la deuda pasa el
  cupo, la barra y el disponible van en `--expense` y el texto agrega **"· sobre el cupo"** (el color nunca va solo).
  Sin cupo registrado: "Sin cupo registrado".
- **Cuentas**: las tarjetas de crédito no se suman al disponible; van aparte en la sección **"Tarjetas de crédito
  (deudas)"**, con ícono `CreditCard`, entidad y "•••• 4321", "Debes"/"Saldo a favor" y enlace a su pantalla.
- **Resumen**: "Patrimonio hoy" lleva la pista **"Activos $ X − deudas $ Y"**; la dona de distribución reparte solo
  los **activos** (centro "Activos") y debajo una línea aparte, "Deudas de …: −$ Y · Patrimonio: $ Z", que nombra
  las deudas que hay: "de tarjetas de crédito", "de préstamos" o "de tarjetas de crédito y préstamos" (aquí la deuda
  sí va con `<Amount signed>` porque resta).
- **Widget "Tarjetas"** del Resumen (`CardsWidget` en `modules/dashboard/components/summary-widgets.tsx`, solo si hay
  tarjetas de crédito): "Debes en N tarjetas" (o "No debes nada en tus tarjetas") con el total; los extractos vencidos
  como aviso `bg-destructive/10 text-destructive` con ícono `TriangleAlert`, `role="status"` y texto ("1 extracto
  vencido sin cubrir el mínimo"); y el próximo pago con la tarjeta, el monto, "Pago mínimo" o "Total del extracto" y
  "antes del …" o "vencido el …".

**Préstamos.** Lo que te deben y lo que debes usan la misma regla (etiqueta + monto sin signo), con el lado dicho en
texto:

- **Pantalla Préstamos**: `StatCard` **"Me deben"** (tono `income`, ícono `HandCoins`, pista "N préstamos con
  saldo"), **"Debo"** (tono `expense`, ícono `Wallet`, "N deudas con saldo") y **"Próximo cobro / pago"** (ícono
  `CalendarClock`; tono `expense` si hay atrasados, si no `neutral`; la pista dice "Cobrar" o "Pagar", el préstamo y la
  fecha). Los atrasados, además, en texto ("2 préstamos atrasados.", `role="status"`). Las tablas "Me deben" y "Debo"
  muestran el saldo sin signo, con "incluye $ X de intereses" debajo en `text-xs`, y el estado con su insignia (5.3).
- **Detalle**: `StatCard` **"Juan te debe"** (tono `income`) o **"Le debes a Mamá"** (tono `expense`) con "Capital … ·
  intereses …"; **"Prestado"** (`neutral`, ícono `Landmark`) y **"Condiciones"** (ícono `Percent`). El tono es
  redundante con la etiqueta.
- **Cuentas**: no suman al disponible. El encabezado agrega "· Debes $ X en préstamos" y "· Te deben $ Y", y hay dos
  secciones, **"Préstamos que debo (deudas)"** y **"Préstamos que me deben"**: cada fila con ícono `HandCoins` en un
  cuadro `bg-secondary`, nombre y persona, "Debes" o "Te debe" encima del monto y enlace al detalle.
- **Patrimonio**: lo que me deben es un activo; en la distribución **Por tipo** aparece como "Préstamo que me deben" y
  en **Por entidad** en su propio grupo **"Préstamos que me deben"** (no en "Sin entidad"). Lo que debo es pasivo: no
  aparece en la dona y entra en la línea de deudas de abajo.
- **Widget "Préstamos"** del Resumen (`LoansWidget`, mismo archivo, solo si hay préstamos con saldo): "Te deben" y
  "Debes" en dos columnas (`text-xl`, sin signo); los atrasados como aviso `bg-destructive/10 text-destructive` con
  `TriangleAlert` y `role="status"` ("1 préstamo atrasado"); y "Próximo cobro" / "Próximo pago" en recuadros con borde:
  el préstamo (enlace), el monto y "Cuota N el …" o "Fecha esperada el …" ("vencida el …" si pasó). Los widgets del
  Resumen son 3, 4 o 5 según haya tarjetas y préstamos, y la rejilla se adapta: `lg:grid-cols-3` con 3,
  `md:grid-cols-2 xl:grid-cols-4` con 4 y `md:grid-cols-2 xl:grid-cols-3` con 5.

## 6. Gráficas

Recharts 3 a través de componentes propios. **No uses Recharts directamente en una página**: usa (o extiende) estos.

| Componente | Tipo | Dónde |
|---|---|---|
| `components/charts/time-series-chart.tsx` | Área, línea o barras en el tiempo | Resumen, Cajitas, Fondos, Tarjetas, Préstamos, Tableros |
| `components/charts/donut-chart.tsx` | Dona + lista de valores | Resumen, Inversiones |
| `components/charts/chart-tooltip.tsx` | `ChartTooltip` y `ChartLegend` | Todas |
| `components/charts/monthly-table.tsx` | Tabla alternativa "Ver como tabla" | Resumen, Cajitas, Fondos, Tarjetas, Préstamos, Tableros |
| `components/charts/palette.ts` | `CHART_COLORS`, `CHART_OTHER`, `CHART_GRID`, `topWithOther` | Todas |
| `modules/dashboard/components/dashboard-charts.tsx` | Ingresos vs gastos (barras), patrimonio (área) | Resumen |
| `modules/dashboard/components/net-flow-chart.tsx` | Ahorro neto (barras sobre/bajo cero) | Tableros |
| `modules/dashboard/components/category-comparison-chart.tsx` | Barras horizontales actual vs anterior | Tableros |
| `modules/dashboard/components/product-rates-chart.tsx` | Barras horizontales de E.A. por tipo | Tableros |
| `modules/cards/components/card-debt-chart.tsx` | Deuda al cierre de cada mes (área, una serie) | Detalle de una tarjeta |
| `modules/dashboard/components/card-report-charts.tsx` | Gasto por tarjeta (barras agrupadas), intereses y cuotas de manejo (barras), deuda por tarjeta (líneas; área si es una) | Tableros → "Tarjetas" (`cards-report.tsx`) |
| `modules/loans/components/loan-owed-chart.tsx` | Lo que se debía al cierre de cada mes (área, una serie: "Me debe" o "Debo") | Detalle de un préstamo |
| `modules/dashboard/components/loan-report-charts.tsx` | Intereses por mes, a favor y a cargo (barras agrupadas, 220 px); saldo al cierre de cada mes, te deben y debes (líneas; área si solo hay un lado) | Tableros → "Préstamos" (`loans-report.tsx`) |

### 6.1 Paleta categórica

Seis colores en **orden fijo** (validados para daltonismo con la skill *dataviz*) más un gris. Los valores oscuros son
otra variante (no el mismo color) para mantener ≥ 3:1 sobre las tarjetas oscuras. Contraste contra `--card`:

| Slot | Claro | vs `#ffffff` | Oscuro | vs `#2d2327` |
|---|---|---|---|---|
| `--chart-1` (morado) | `#8847ba` | 5,74:1 | `#a374d6` | 4,36:1 |
| `--chart-2` (verde) | `#1baf7a` | 2,82:1 | `#199e70` | 4,46:1 |
| `--chart-3` (naranja) | `#eb6834` | 3,20:1 | `#d95926` | 3,91:1 |
| `--chart-4` (azul) | `#2a78d6` | 4,42:1 | `#3987e5` | 4,18:1 |
| `--chart-5` (amarillo) | `#eda100` | 2,17:1 | `#c98500` | 4,95:1 |
| `--chart-6` (rosado) | `#e87ba4` | 2,69:1 | `#d55181` | 3,85:1 |
| `--chart-other` (gris) | `#a29aa8` | 2,72:1 | `#7d7280` | 3,32:1 |
| `--chart-grid` | `#ece8f0` | 1,21:1 | `#3a3036` | 1,20:1 |

- En claro, `chart-2`, `chart-5`, `chart-6` y "Otros" no llegan a 3:1: por eso la dona siempre muestra la lista con
  nombre, monto y porcentaje, y toda gráfica tiene tooltip y tabla o lista. La rejilla es tenue a propósito.
- **Nunca cambies el orden de los slots** ni los recicles: la serie 1 siempre es morado, la 2 verde, etc. En código,
  `CHART_COLORS[i]` (son `var(--chart-N)`, así cambian solos con el modo).
- La serie 1 de las gráficas **no** cambió con el ajuste de `--primary` oscuro (14.4): `--chart-1` oscuro sigue en
  `#a374d6`.

### 6.2 Categorías: máximo 6 + "Otros"

`topWithOther(items, max = 6)` ordena de mayor a menor, asigna `CHART_COLORS[0..5]` a las 6 primeras y agrupa el resto
en **"Otros"** con `--chart-other`. Úsalo siempre antes de una dona o cualquier gráfica por categoría. El color
corresponde al **puesto** (la más grande es morada), no a la categoría: el nombre se lee en la lista. Excepción con
color por significado: `ProductRatesChart` colorea por tipo de producto en orden fijo (Cajitas = 1, CDTs = 2,
Fondos = 3, Préstamos = 4: `CHART_COLORS[3]`, azul), nunca por rango. El tipo "Préstamos" (los que me deben con
interés, con su tasa mensual llevada a E.A.) solo aparece si hay alguno, y la leyenda solo lista los tipos presentes.

**Tarjetas: color fijo por tarjeta, 5 + "Otras".** En Tableros → "Tarjetas" el color sigue a la **tarjeta**, no a su
puesto: `cardSeries` (`modules/dashboard/domain/card-report.ts`) les da un lugar por **orden de creación** (incluidas
las archivadas), así una tarjeta conserva su color aunque cambie el rango o el monto. Las 5 primeras
(`MAX_CARD_SERIES`) usan `CHART_COLORS[colorIndex]` (`--chart-1` a `--chart-5`); de la 6.ª en adelante se suman en
**"Otras"** con `CHART_OTHER`. Nunca se repite un color. La gráfica de deuda usa solo las de crédito, con el mismo
color que tienen en la de gasto.

### 6.3 Significados fijos

| Qué | Color | Dónde |
|---|---|---|
| Ingresos / sobró | `--chart-1` (morado) | `CashflowChart`, `NetFlowChart` |
| Gastos / faltó | `--chart-3` (naranja) | `CashflowChart`, `NetFlowChart` |
| Período actual | `--chart-1` | `CategoryComparisonChart` |
| Período anterior | `--chart-other` (gris, para que resalte el actual) | `CategoryComparisonChart` |
| "Otros" | `--chart-other` | `topWithOther` |
| Cada tarjeta | `--chart-1` … `--chart-5` según su orden de creación | `CardSpendChart`, `CardDebtByMonthChart` |
| "Otras" tarjetas (6.ª en adelante) | `--chart-other` | `cardSeries` |
| Tipo de producto: Cajitas, CDTs, Fondos, Préstamos | `--chart-1`, `--chart-2`, `--chart-3`, `--chart-4` | `ProductRatesChart` |
| Préstamos: a tu favor / te deben | `--chart-1` (morado) | `LoanInterestChart`, `LoanOwedByMonthChart` |
| Préstamos: a tu cargo / debes | `--chart-3` (naranja) | `LoanInterestChart`, `LoanOwedByMonthChart` |
| Una sola serie | `--chart-1` (por defecto) | Patrimonio, saldo y tasa de cajitas y fondos; deuda de una tarjeta y saldo de un préstamo (detalle); intereses y cuotas de manejo |

**Ingreso vs gasto en gráficas es morado vs naranja, nunca verde vs rojo** (indistinguibles para deuteranopía y
protanopía). El verde/rojo de `--income`/`--expense` es solo para texto con signo. En las gráficas de préstamos el
color sigue al **lado** (te deben / a tu favor = `--chart-1` morado, debes / a tu cargo = `--chart-3` naranja, como ingreso y gasto), el mismo en las dos
gráficas, y la leyenda lo nombra ("A tu favor (te deben)", "A tu cargo (debes)", "Te deben", "Debes").

### 6.4 Reglas de forma

- **Un solo eje Y, nunca doble eje.** `TimeSeriesChart` tiene un solo `YAxis`; si las medidas son distintas, van en
  gráficas separadas (`FundBalanceChart` + `FundRateChart`).
- **Barras ≤ 24 px con punta redondeada de 4 px**: `maxBarSize={24}` y `radius={[4, 4, 0, 0]}`. Las horizontales
  usan 14–16 px y `radius={[0, 4, 4, 0]}`; las que pueden ser negativas (ahorro neto), `radius={4}`. Separación:
  `barCategoryGap="24%"` (28 % en tasas) y `barGap={2}` entre series.
- **Líneas de 2 px**: `strokeWidth={2}`, `type="monotone"`, sin puntos (`dot={false}`); punto activo de 4 px con
  borde color `--card`. **Áreas**: trazo de 2 px y relleno del mismo color al 10 % (`fillOpacity={0.1}`).
- **Rejilla sólida y tenue**: `CartesianGrid` con `--chart-grid` de 1 px; solo líneas horizontales en series de
  tiempo y solo verticales en barras horizontales.
- **Ejes**: sin marcas (`tickLine={false}`), texto de 11 px en `--muted-foreground`; eje Y sin línea y de 64 px de
  ancho; montos con `formatMoneyCompact`, porcentajes como `9,5 %`, meses con `formatMonthShort`.
- **Línea de cero**: `ReferenceLine y={0}` en `--muted-foreground` cuando hay negativos (`zeroLine`, ahorro neto).
- **Cursor del tooltip**: en barras, banda `--muted` al 60 %; en líneas y áreas, línea de 1 px `--muted-foreground`.
- **Dona**: agujero del 64 %, 1,5° entre segmentos, borde de 2 px color `--card`, total compacto al centro, sin
  animación.
- **Alturas**: series de tiempo 260 px (tasa de cajita 200, intereses y cuotas de manejo 200, intereses de préstamos
  220), ahorro neto 240, dona
  220; barras horizontales según las filas (`filas × 44 + 32` en la comparación, `filas × 32 + 32` en tasas).

### 6.5 Tooltip, leyenda y texto

- **Tooltip en toda gráfica** con `ChartTooltip`: tarjeta `popover` con sombra, la etiqueta (mes) en gris arriba y por
  serie una línea corta del color + **valor en negrita tabular** + nombre en gris. Los montos van completos
  (`formatMoney`), no compactos; el ahorro neto lleva signo `+`/`−`.
- **Leyenda solo con 2+ series** (`ChartLegend`, encima de la gráfica): cuadrito (barras/áreas) o línea (líneas) de
  color + nombre. Con una serie, el título de la tarjeta la nombra. `NetFlowChart` tiene una serie pero dos colores,
  así que su leyenda explica el color ("Sobró…" / "Faltó…").
- **El texto nunca va en el color de la serie**: leyendas, ejes, tooltips y listas usan `foreground` o
  `muted-foreground`; el color solo está en la clave (cuadrito, línea, segmento).

### 6.6 Alternativa accesible: tabla o lista

Toda gráfica tiene sus cifras en texto:

| Gráfica | Alternativa |
|---|---|
| Ingresos vs gastos, patrimonio (Resumen) | `MonthlyTable` "Ver como tabla" |
| Saldo y tasa de Cajitas y Fondos | `MonthlyTable` (con la moneda de la cuenta; `unit="percent"` para tasas) |
| Donas (categorías, patrimonio, inversiones) | Lista lateral con nombre, monto y % (lectura principal) |
| Ahorro neto (Tableros) | `<details>` "Detalle por mes" (abierto si hay ≤ 6 meses) |
| Comparación por categoría | Tabla siempre visible con todas las categorías (la gráfica muestra las 8 mayores) |
| E.A. por producto | Tabla de productos debajo |
| Deuda al cierre de cada mes (detalle de una tarjeta) | `MonthlyTable` "Ver como tabla" (columna "Deuda") |
| Tarjetas en Tableros: gasto por tarjeta, intereses y cuotas, deuda por tarjeta | `MonthlyTable` en cada una (una columna por tarjeta + "Total"; "Cargos" en la de intereses) |
| Lo que te debía / debías al cierre de cada mes (detalle de un préstamo) | `MonthlyTable` "Ver como tabla" (columna "Saldo") |
| Préstamos en Tableros: intereses por mes, saldo al cierre de cada mes | `MonthlyTable` en cada una ("A tu favor" y "A tu cargo"; "Te deben" y "Debes", solo los lados que hay) |

`MonthlyTable` es un `<details>` cerrado ("Ver como tabla") con `<caption class="sr-only">`, `th scope="col"` y
`th scope="row"` por mes, cifras `tabular` alineadas a la derecha y `—` para valores vacíos.

### 6.7 Qué tipo usar

| Pregunta | Tipo | Componente |
|---|---|---|
| ¿Cómo evoluciona un saldo/acumulado? | **Área** (una serie) | `TimeSeriesChart kind="area"` |
| ¿Cómo cambia una tasa o se comparan tendencias? | **Línea** | `TimeSeriesChart kind="line" unit="percent"` |
| ¿Cuánto por período (ingresos, gastos)? | **Barras verticales** | `TimeSeriesChart kind="bar"` |
| ¿Cuánto por período con cada tarjeta? | **Barras verticales agrupadas** (una serie por tarjeta) | `CardSpendChart` |
| ¿Cómo evoluciona la deuda de cada tarjeta? | **Líneas** (área si es una sola tarjeta) | `CardDebtByMonthChart` |
| ¿Cuánto interés de préstamos a favor y a cargo cada mes? | **Barras verticales agrupadas** (dos series) | `LoanInterestChart` |
| ¿Cómo evoluciona lo que me deben y lo que debo? | **Líneas** (área si solo hay un lado) | `LoanOwedByMonthChart`; en el detalle, `LoanOwedChart` (área) |
| ¿Sobra o falta cada mes? | Barras sobre/bajo cero | `NetFlowChart` |
| ¿Cada categoría vs el período anterior? | **Barras horizontales** agrupadas | `CategoryComparisonChart` |
| Ranking con nombres largos | Barras horizontales | `ProductRatesChart` |
| ¿Cómo se reparte un total? (≤ 6 + Otros) | **Dona** + lista | `DonutChart` con `topWithOther` |

No se usan: doble eje, barras apiladas, tortas sin agujero, 3D, gradientes ni más de 6 colores.

## 7. Navegación y layout responsive

Breakpoints de Tailwind por defecto: `sm` 640 px, `md` 768 px, `lg` 1024 px, `xl` 1280 px.

- **Menos de `lg` (celular y tableta)**: header con "Mis Finanzas" y **barra inferior** fija (`MobileNav`) con
  Resumen, Movimientos, Cajitas y "Más" (panel inferior con todas las secciones, tema y salir). Para registrar, un
  **botón flotante "+"** morado de 56 px, abajo a la derecha, encima de la barra inferior.
- **Desde `lg` (escritorio)**: **barra lateral** oscura fija de 240 px (`AppSidebar`) con logo, secciones, modo
  claro/oscuro y cerrar sesión. Para registrar, el botón "Registrar" (tamaño `lg`) del header.

- Las secciones salen de `components/layout/nav-items.ts` (`NAV_ITEMS`; `MOBILE_PRIMARY` define las de la barra
  inferior). El registro rápido (`QuickAdd`) es un diálogo disponible en toda la app.
- La barra inferior respeta `env(safe-area-inset-bottom)` (iPhone) y usa `bg-card/95` con desenfoque. El header es
  `sticky` sin `backdrop-filter` (si lo tuviera, el botón flotante quedaría mal posicionado).
- Patrones por ancho: `sm` apila/alinea el `PageHeader` y pone KPIs en 2 columnas; `md` cambia listas de tarjetas a 2
  columnas y la tabla de Movimientos/portafolio por una lista en celular; `lg` paneles en 3 columnas (gráfica de 2/3 +
  dona de 1/3); `xl` KPIs en 5 columnas y tarjetas en 3. Tablas anchas: `overflow-x-auto` con `min-w-[…]`.

## 8. Accesibilidad

- **Foco visible**: los componentes shadcn usan `focus-visible:ring-3 ring-ring/80` (≥ 3:1). Enlaces, botones propios,
  `<summary>` y elementos con `tabindex` (incluidas las gráficas) tienen un contorno sólido de 2 px a 2 px de
  distancia (regla en `@layer base` de `globals.css`, color `outline-ring`). En la barra lateral, `--ring` se cambia por
  `--sidebar-ring` (`#9bb1ff`) con `[--ring:var(--sidebar-ring)]`.
- **"Saltar al contenido"**: primer elemento enfocable de la zona privada, visible solo al recibir foco, lleva a
  `<main id="contenido" tabIndex={-1}>`. `scroll-padding-top: 4.5rem` y `scroll-padding-bottom: 5.5rem` evitan que el
  header y la barra inferior tapen el elemento enfocado.
- **Etiquetas**: todo `Field` asocia su `Label`; los botones de solo ícono, buscador y filtros tienen `aria-label`; los
  íconos decorativos `aria-hidden`; el cerrar de diálogos dice "Cerrar".
- **`aria-*` en uso**: `aria-current="page"` (navegación y menú "Más"), `aria-pressed` (atajos de fecha, selector de
  íconos), `aria-invalid` (campos con error), `aria-live="polite"` (vistas previas de cálculos), `aria-busy` (carga),
  `aria-labelledby` (secciones), `aria-label` en `nav` ("Principal", "Cambiar de mes", "Cambiar de período") y en
  barras de progreso ("Avance de la meta: 40 %", "Cupo usado: 45 %"); `role="alert"` (errores), `role="status"`
  (carga, avisos), `role="radiogroup"` y `role="group"`.
- **Gráficas**: Recharts 3 las hace enfocables y navegables con flechas (capa de accesibilidad activa por defecto),
  mostrando el tooltip; además cada una tiene tabla o lista (6.6) con `<caption>` y encabezados con `scope`.
- **Contraste**: sección 2.4; todo el texto pasa 4,5:1 en ambos modos.
- **Nada depende solo del color**: montos con signo, estados con texto e ícono, variaciones con flecha y signo, metas
  con porcentaje y texto, gráficas con leyenda, tooltip y tabla.
- `<html lang="es-CO">`; títulos de página "Sección · Mis Finanzas".

## 9. Modo oscuro

- **Cómo se activa**: `next-themes` (`ThemeProvider` en `app/layout.tsx`) pone la clase `dark` en `<html>`
  (`attribute="class"`, `defaultTheme="light"`, `enableSystem`, `disableTransitionOnChange`). El usuario lo cambia con
  "Modo oscuro / Modo claro" en la barra lateral o "Tema" en el menú "Más"; la elección se recuerda en el navegador.
  Tailwind lo aplica con `@custom-variant dark (&:is(.dark *))`.
- **Qué cambia**: solo los valores de los tokens (sección 2.2). Fondo `#1c1619`, tarjetas y popovers con el secundario
  de la marca `#2D2327`, barra lateral más oscura (`#161114`), `primary` más claro (`#ae84dd`) con texto oscuro,
  `income`/`expense`/`destructive` más claros, bordes como blanco translúcido, inputs con `dark:bg-input/30` y
  variantes oscuras propias de las series de gráficas. Los toasts siguen el tema.
- **`theme-color`** del navegador: `#f7f5fa` o `#1c1619` según la preferencia del sistema (`prefers-color-scheme`), no
  según el tema elegido en la app. El manifest usa el claro.
- Regla: nunca escribas colores fijos ni `dark:` para colores de marca o de texto; agrega o ajusta el token en
  `:root` y `.dark`. `dark:` solo se usa en ajustes de componentes shadcn y en inputs propios (`MoneyInput`, tasa de
  cajitas, `<select>` nativos de Tableros) para `dark:bg-input/30`.

## 10. Marca e íconos de la app

- **Glifo**: billetera (lucide `wallet`) blanca sobre `#8847BA`, igual al logo de la barra lateral y del login. Un solo
  dibujo en `src/components/brand/brand-icon.tsx` (`BrandIcon`, para `ImageResponse` de `next/og`) con parámetros de
  tamaño, proporción del glifo y radio de esquinas.
- **Archivos generados en el build** (sin imágenes que mantener):

| Archivo | Tamaños | Forma |
|---|---|---|
| `src/app/icon.tsx` | 32, 192, 512 px | Glifo al 60 %, esquinas al 22 % |
| `src/app/apple-icon.tsx` | 180 px | Cuadrado (iOS redondea), glifo al 58 % |
| `src/app/icons/maskable/route.tsx` | 512 px | A sangre, glifo al 46 % (zona segura del 80 %); no es favicon |
| `src/app/favicon.ico` | 16, 32, 48 px | Generado con script (abajo), glifo al 66 % |

- **PWA** (`src/app/manifest.ts`): "Mis Finanzas" / "Finanzas", `es-CO`, inicia en `/resumen`, `standalone`, colores
  `#f7f5fa`, íconos `any` (192, 512) y `maskable`, atajos a Movimientos y Cajitas. Sin service worker a propósito.
- **Regenerar el favicon** (solo si cambia `brand-icon.tsx`): `npm run icons:favicon` (ejecuta
  `scripts/generate-favicon.tsx`, que empaqueta los PNG de 16/32/48 px en `src/app/favicon.ico`). Los demás íconos se
  regeneran solos al compilar.

## 11. Reglas para contribuir

### Pantalla nueva

- [ ] Agrega la sección en `NAV_ITEMS` (y en `MOBILE_PRIMARY` solo si es de uso diario).
- [ ] `PageHeader` con título (`h1`) y descripción; contenido en `Card` con título y descripción de qué incluye.
- [ ] Solo tokens (`bg-card`, `text-muted-foreground`, `text-income`…); ningún hex ni `dark:` de color. Si falta un
      color, créalo en `:root` y `.dark` y mide su contraste (≥ 4,5:1 texto, ≥ 3:1 no texto).
- [ ] Montos con `<Amount>` / `formatMoney`, fechas con `formatDate`/`formatMonth`, % con `formatPct`; cifras
      `tabular`, alineadas a la derecha en tablas.
- [ ] Estado vacío que diga qué hacer; acciones destructivas con `ConfirmAction`; resultados con toast.
- [ ] Formularios con `Field`, `MoneyInput`/`DecimalInput` y los selects de entidades; errores con `aria-invalid`.
- [ ] Botones de solo ícono con `aria-label`; íconos decorativos `aria-hidden`; estados con texto + ícono.
- [ ] Probar en celular (barra inferior y botón flotante no tapan nada; tablas con scroll horizontal) y en oscuro.
- [ ] Recorrer con Tab: foco visible en todo, orden lógico, "Saltar al contenido" funciona.

### Gráfica nueva

- [ ] Usa `TimeSeriesChart` o `DonutChart`; si necesitas otra forma, cópiale ejes, rejilla, tooltip y leyenda a un
      componente nuevo en `components/charts` o en el módulo.
- [ ] Colores de `CHART_COLORS` en orden (sin saltar ni reciclar), `CHART_OTHER` para "Otros"/anterior,
      `topWithOther` si hay categorías (máximo 6 + Otros). Si el color debe seguir a una cosa (como cada tarjeta, 6.2),
      dale un lugar fijo y agrupa lo que no quepa en "Otras".
- [ ] Ingreso/gasto: morado (`CHART_COLORS[0]`) vs naranja (`CHART_COLORS[2]`), nunca verde vs rojo.
- [ ] Un solo eje Y; si hay dos unidades, dos gráficas.
- [ ] Barras ≤ 24 px con punta redondeada de 4 px; líneas de 2 px; rejilla `CHART_GRID` sólida.
- [ ] `ChartTooltip` siempre; `ChartLegend` solo con 2+ series (o cuando el color tiene un significado que explicar).
- [ ] Ningún texto en el color de la serie.
- [ ] Alternativa en texto: `MonthlyTable` ("Ver como tabla"), lista de valores o tabla junto a la gráfica, con
      `<caption>`.
- [ ] Revisar en claro y oscuro, y con un simulador de daltonismo si se agrega un significado de color nuevo.
