"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Moon, Sun, Wallet } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";
import { logoutAction } from "@/modules/auth/actions";
import { isActive, NAV_ITEMS } from "./nav-items";

export function AppSidebar({ displayName }: { displayName: string }) {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <aside className="bg-sidebar text-sidebar-foreground [--ring:var(--sidebar-ring)] sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-sidebar-border lg:flex">
      <div className="flex items-center gap-2.5 px-5 py-6">
        <span className="bg-sidebar-primary text-sidebar-primary-foreground grid size-9 place-items-center rounded-xl">
          <Wallet className="size-5" />
        </span>
        <div className="leading-tight">
          <p className="font-semibold">Mis Finanzas</p>
          <p className="text-xs text-sidebar-foreground/60">Hola, {displayName}</p>
        </div>
      </div>

      <nav className="flex-1 space-y-0.5 px-3" aria-label="Principal">
        {NAV_ITEMS.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-sidebar-primary text-sidebar-primary-foreground font-medium"
                  : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              )}
            >
              <item.icon className="size-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="space-y-0.5 border-t border-sidebar-border px-3 py-4">
        <button
          type="button"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          className="text-sidebar-foreground/75 hover:bg-sidebar-accent flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm"
        >
          {resolvedTheme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
          {resolvedTheme === "dark" ? "Modo claro" : "Modo oscuro"}
        </button>
        <form action={logoutAction}>
          <button
            type="submit"
            className="text-sidebar-foreground/75 hover:bg-sidebar-accent flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm"
          >
            <LogOut className="size-4" />
            Cerrar sesión
          </button>
        </form>
      </div>
    </aside>
  );
}
