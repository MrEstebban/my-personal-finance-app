import {
  ArrowLeftRight,
  BarChart3,
  CreditCard,
  HandCoins,
  Landmark,
  LayoutDashboard,
  LineChart,
  PiggyBank,
  ScrollText,
  Settings,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

/** Navegación principal. Para agregar una sección nueva, agrégala aquí. */
export const NAV_ITEMS: NavItem[] = [
  { href: "/resumen", label: "Resumen", icon: LayoutDashboard },
  { href: "/movimientos", label: "Movimientos", icon: ArrowLeftRight },
  { href: "/cuentas", label: "Cuentas", icon: Landmark },
  { href: "/tarjetas", label: "Tarjetas", icon: CreditCard },
  { href: "/prestamos", label: "Préstamos", icon: HandCoins },
  { href: "/cajitas", label: "Cajitas", icon: PiggyBank },
  { href: "/cdts", label: "CDTs", icon: ScrollText },
  { href: "/fondos", label: "Fondos", icon: LineChart },
  { href: "/inversiones", label: "Inversiones", icon: TrendingUp },
  { href: "/tableros", label: "Tableros", icon: BarChart3 },
  { href: "/configuracion", label: "Configuración", icon: Settings },
];

/** Accesos de la barra inferior en el celular (el resto queda en "Más"). */
export const MOBILE_PRIMARY = ["/resumen", "/movimientos", "/cajitas"];

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
