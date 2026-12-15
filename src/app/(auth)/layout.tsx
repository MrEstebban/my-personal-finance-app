import { Wallet } from "lucide-react";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-sidebar p-10 text-sidebar-foreground lg:flex">
        <div className="flex items-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground">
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
        <div
          aria-hidden
          className="absolute -right-24 -bottom-24 size-96 rounded-full bg-sidebar-primary/40 blur-3xl"
        />
        <div aria-hidden className="absolute top-24 -right-10 size-56 rounded-full bg-tertiary/25 blur-3xl" />
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}
