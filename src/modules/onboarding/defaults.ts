import "server-only";
import type { CategoryKind } from "@/generated/prisma/enums";
import type { Tx } from "@/lib/db";

/**
 * Datos iniciales de un usuario nuevo: entidades financieras colombianas
 * comunes y categorías con palabras clave para el bot de Telegram.
 * Se puede editar todo después desde Configuración.
 */

export const DEFAULT_INSTITUTIONS: { name: string; color: string }[] = [
  { name: "Bancolombia", color: "#FDDA24" },
  { name: "Nu", color: "#820AD1" },
  { name: "Nequi", color: "#DA0081" },
  { name: "Daviplata", color: "#E30613" },
  { name: "Davivienda", color: "#ED1C24" },
  { name: "Banco de Bogotá", color: "#003B71" },
  { name: "BBVA", color: "#004481" },
  { name: "Lulo Bank", color: "#C4D600" },
  { name: "Tyba", color: "#2D2D86" },
  { name: "Trii", color: "#1F2A44" },
];

type DefaultCategory = { kind: CategoryKind; name: string; icon: string; color: string; keywords: string[] };

export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  // Gastos
  {
    kind: "EXPENSE",
    name: "Mercado",
    icon: "shopping-cart",
    color: "#1baf7a",
    keywords: ["mercado", "supermercado", "d1", "ara", "exito", "éxito", "olimpica", "carulla", "jumbo"],
  },
  {
    kind: "EXPENSE",
    name: "Restaurantes",
    icon: "utensils",
    color: "#eb6834",
    keywords: [
      "almuerzo",
      "cena",
      "desayuno",
      "restaurante",
      "rappi",
      "domicilio",
      "comida",
      "café",
      "cafe",
      "pizza",
      "hamburguesa",
    ],
  },
  {
    kind: "EXPENSE",
    name: "Transporte",
    icon: "car",
    color: "#2a78d6",
    keywords: [
      "uber",
      "taxi",
      "didi",
      "cabify",
      "gasolina",
      "transmilenio",
      "metro",
      "bus",
      "peaje",
      "parqueadero",
      "sitp",
    ],
  },
  {
    kind: "EXPENSE",
    name: "Vivienda",
    icon: "home",
    color: "#8847ba",
    keywords: ["arriendo", "administración", "administracion", "hipoteca"],
  },
  {
    kind: "EXPENSE",
    name: "Servicios",
    icon: "zap",
    color: "#eda100",
    keywords: [
      "luz",
      "agua",
      "gas",
      "internet",
      "celular",
      "plan",
      "energía",
      "energia",
      "claro",
      "movistar",
      "tigo",
      "etb",
    ],
  },
  {
    kind: "EXPENSE",
    name: "Salud",
    icon: "heart-pulse",
    color: "#e34948",
    keywords: [
      "eps",
      "medicina",
      "medicamento",
      "droguería",
      "drogueria",
      "médico",
      "medico",
      "odontólogo",
      "prepagada",
    ],
  },
  {
    kind: "EXPENSE",
    name: "Educación",
    icon: "graduation-cap",
    color: "#6250d6",
    keywords: ["curso", "universidad", "colegio", "libro", "platzi", "udemy", "matrícula"],
  },
  {
    kind: "EXPENSE",
    name: "Entretenimiento",
    icon: "film",
    color: "#e87ba4",
    keywords: ["cine", "netflix", "spotify", "concierto", "fiesta", "rumba", "disney", "hbo", "youtube", "juego"],
  },
  {
    kind: "EXPENSE",
    name: "Compras",
    icon: "shopping-bag",
    color: "#d95926",
    keywords: ["ropa", "amazon", "mercadolibre", "zapatos", "falabella", "tienda"],
  },
  {
    kind: "EXPENSE",
    name: "Cuidado personal",
    icon: "sparkles",
    color: "#c97bd6",
    keywords: ["peluquería", "peluqueria", "gimnasio", "gym", "barbería", "barberia", "spa"],
  },
  {
    kind: "EXPENSE",
    name: "Viajes",
    icon: "plane",
    color: "#3987e5",
    keywords: ["vuelo", "hotel", "airbnb", "viaje", "tiquete", "avianca", "latam"],
  },
  {
    kind: "EXPENSE",
    name: "Mascotas",
    icon: "paw-print",
    color: "#8a6d3b",
    keywords: ["veterinario", "concentrado", "mascota", "perro", "gato"],
  },
  {
    kind: "EXPENSE",
    name: "Deudas y tarjetas",
    icon: "credit-card",
    color: "#52514e",
    keywords: ["tarjeta", "crédito", "credito", "cuota", "préstamo", "prestamo"],
  },
  {
    kind: "EXPENSE",
    name: "Impuestos",
    icon: "landmark",
    color: "#2d2327",
    keywords: ["predial", "4x1000", "renta", "impuesto", "dian", "vehicular"],
  },
  { kind: "EXPENSE", name: "Regalos", icon: "gift", color: "#d55181", keywords: ["regalo", "cumpleaños", "navidad"] },
  { kind: "EXPENSE", name: "Otros gastos", icon: "circle-ellipsis", color: "#a29aa8", keywords: [] },
  // Ingresos
  {
    kind: "INCOME",
    name: "Salario",
    icon: "briefcase",
    color: "#8847ba",
    keywords: ["salario", "nómina", "nomina", "sueldo", "quincena", "pago"],
  },
  {
    kind: "INCOME",
    name: "Honorarios",
    icon: "laptop",
    color: "#2a78d6",
    keywords: ["freelance", "honorarios", "proyecto", "consultoría", "consultoria"],
  },
  {
    kind: "INCOME",
    name: "Primas y bonos",
    icon: "award",
    color: "#eda100",
    keywords: ["prima", "bono", "bonificación", "cesantías", "cesantias"],
  },
  { kind: "INCOME", name: "Ventas", icon: "store", color: "#1baf7a", keywords: ["venta", "vendí", "vendi"] },
  {
    kind: "INCOME",
    name: "Arriendos",
    icon: "building",
    color: "#eb6834",
    keywords: ["arriendo recibido", "inquilino"],
  },
  {
    kind: "INCOME",
    name: "Reembolsos",
    icon: "undo-2",
    color: "#9bb1ff",
    keywords: ["reembolso", "devolución", "devolucion", "me pagaron"],
  },
  { kind: "INCOME", name: "Regalos recibidos", icon: "gift", color: "#e87ba4", keywords: ["regalo recibido"] },
  { kind: "INCOME", name: "Otros ingresos", icon: "circle-ellipsis", color: "#a29aa8", keywords: [] },
];

export async function seedUserDefaults(tx: Tx, userId: string) {
  await tx.institution.createMany({
    data: DEFAULT_INSTITUTIONS.map((i) => ({ ...i, userId })),
    skipDuplicates: true,
  });
  await tx.category.createMany({
    data: DEFAULT_CATEGORIES.map((c) => ({ ...c, userId })),
    skipDuplicates: true,
  });
}
