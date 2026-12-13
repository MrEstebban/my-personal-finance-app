import { Wallet } from "lucide-react";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="bg-sidebar text-sidebar-foreground relative hidden flex-col justify-between overflow-hidden p-10 lg:flex">
        <div className="flex items-center gap-2.5">
          <span className="bg-sidebar-primary text-sidebar-primary-foreground grid size-10 place-items-center rounded-xl">
            <Wallet className="size-5" />
          </span>
          <span className="text-lg font-semibold">Mis Finanzas</span>
        </div>
        <div className="relative z-10 max-w-md space-y-3">
          <p className="text-3xl leading-tight font-semibold">Tu dinero, claro y en un solo lugar.</p>
          <p className="text-sidebar-foreground/70">
            Ingresos, gastos, cajitas, CDTs, fondos e inversiones. Privado y protegido con verificación en dos pasos.
          </p>
        </div>
        <div aria-hidden className="bg-sidebar-primary/40 absolute -right-24 -bottom-24 size-96 rounded-full blur-3xl" />
        <div aria-hidden className="bg-tertiary/25 absolute top-24 -right-10 size-56 rounded-full blur-3xl" />
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}
