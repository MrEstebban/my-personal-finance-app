import {
  Award,
  Briefcase,
  Building,
  Car,
  CircleEllipsis,
  CreditCard,
  Film,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Landmark,
  Laptop,
  PawPrint,
  Plane,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Store,
  Tag,
  Undo2,
  Utensils,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

/** Íconos disponibles para categorías (nombre guardado en BD → componente). */
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  "shopping-cart": ShoppingCart,
  utensils: Utensils,
  car: Car,
  home: Home,
  zap: Zap,
  "heart-pulse": HeartPulse,
  "graduation-cap": GraduationCap,
  film: Film,
  "shopping-bag": ShoppingBag,
  sparkles: Sparkles,
  plane: Plane,
  "paw-print": PawPrint,
  "credit-card": CreditCard,
  landmark: Landmark,
  gift: Gift,
  briefcase: Briefcase,
  laptop: Laptop,
  award: Award,
  store: Store,
  building: Building,
  "undo-2": Undo2,
  "circle-ellipsis": CircleEllipsis,
  tag: Tag,
};

export function CategoryIcon({
  icon,
  color,
  className,
}: {
  icon: string | null | undefined;
  color?: string | null;
  className?: string;
}) {
  const Icon = (icon && CATEGORY_ICONS[icon]) || Tag;
  return (
    <span
      className={cn("grid size-7 shrink-0 place-items-center rounded-lg", className)}
      style={{ backgroundColor: `${color ?? "#a29aa8"}22`, color: color ?? "#a29aa8" }}
    >
      <Icon className="size-3.5" />
    </span>
  );
}
