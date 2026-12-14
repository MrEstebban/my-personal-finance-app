"use client";

import { useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** Pestañas de Configuración; la activa queda en `?tab=` para poder recargar o enlazar directo. */
export function SettingsTabs({
  tabs,
  initial,
  children,
}: {
  tabs: { value: string; label: string }[];
  initial: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [tab, setTab] = useState(initial);
  return (
    <Tabs
      value={tab}
      onValueChange={(next) => {
        setTab(next);
        router.replace(`${pathname}?tab=${next}`, { scroll: false });
      }}
      className="gap-4"
    >
      <TabsList className="grid h-auto w-full grid-cols-2 sm:inline-flex sm:w-fit">
        {tabs.map((t) => (
          <TabsTrigger key={t.value} value={t.value}>
            {t.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {children}
    </Tabs>
  );
}
