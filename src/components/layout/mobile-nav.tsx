"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Menu, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { logoutAction } from "@/modules/auth/actions";
import { isActive, MOBILE_PRIMARY, NAV_ITEMS } from "./nav-items";

/** Barra inferior para celular: accesos principales + menú "Más". */
export function MobileNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  const primary = NAV_ITEMS.filter((i) => MOBILE_PRIMARY.includes(i.href));

  return (
    <nav
      aria-label="Principal"
      className="bg-card/95 fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <div className="grid grid-cols-4">
        {primary.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-col items-center gap-1 py-2.5 text-[11px]",
                active ? "text-primary font-medium" : "text-muted-foreground",
              )}
            >
              <item.icon className="size-5" />
              {item.label}
            </Link>
          );
        })}
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger className="text-muted-foreground flex flex-col items-center gap-1 py-2.5 text-[11px]">
            <Menu className="size-5" />
            Más
          </SheetTrigger>
          <SheetContent side="bottom" className="rounded-t-2xl pb-[calc(env(safe-area-inset-bottom)+1rem)]">
            <SheetHeader>
              <SheetTitle>Menú</SheetTitle>
            </SheetHeader>
            <div className="grid grid-cols-3 gap-2 px-4">
              {NAV_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  aria-current={isActive(pathname, item.href) ? "page" : undefined}
                  className={cn(
                    "flex flex-col items-center gap-1.5 rounded-xl border p-3 text-xs",
                    isActive(pathname, item.href) && "border-primary text-accent-foreground bg-accent",
                  )}
                >
                  <item.icon className="size-5" />
                  {item.label}
                </Link>
              ))}
              <button
                type="button"
                onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
                className="flex flex-col items-center gap-1.5 rounded-xl border p-3 text-xs"
              >
                {resolvedTheme === "dark" ? <Sun className="size-5" /> : <Moon className="size-5" />}
                Tema
              </button>
              <form action={logoutAction} className="contents">
                <button type="submit" className="flex flex-col items-center gap-1.5 rounded-xl border p-3 text-xs">
                  <LogOut className="size-5" />
                  Salir
                </button>
              </form>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </nav>
  );
}
