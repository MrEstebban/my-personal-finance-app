import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeftRight, Landmark, LineChart, PiggyBank, Settings, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Amount } from "@/components/amount";
import { StatCard } from "@/components/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { formatMonth, monthKey, monthRange, todayIso } from "@/lib/dates";
import { requireUser } from "@/modules/auth/session";
import { listAccounts } from "@/modules/accounts/queries";
import { getPocketsOverview } from "@/modules/pockets/queries";
import { getFundsOverview } from "@/modules/funds/queries";
import { listTransactions } from "@/modules/transactions/queries";
import { transactionFiltersSchema } from "@/modules/transactions/schemas";
import { BASIC_ACCOUNT_TYPES } from "@/modules/transactions/domain/ledger";

export const metadata: Metadata = { title: "Resumen" };

const SHORTCUTS = [
  { href: "/movimientos", label: "Movimientos", description: "Historial con filtros y exportación", icon: ArrowLeftRight },
  { href: "/cuentas", label: "Cuentas", description: "Bancos, billeteras y efectivo", icon: Landmark },
  { href: "/cajitas", label: "Cajitas", description: "Ahorro con rentabilidad diaria", icon: PiggyBank },
  { href: "/fondos", label: "Fondos", description: "Fondos de inversión colectiva", icon: LineChart },
  { href: "/configuracion", label: "Configuración", description: "Seguridad y preferencias", icon: Settings },
];

/**
 * Resumen TEMPORAL (paso 0.5.5): totales básicos y accesos directos para poder
 * entrar a la app y probarla. El tablero completo se construye en la Fase 9.
 */
export default async function SummaryPage() {
  const user = await requireUser();
  const month = monthKey(todayIso());
  const { from, to } = monthRange(month);
  const [accounts, pockets, funds, thisMonth] = await Promise.all([
    listAccounts(user.id, { types: [...BASIC_ACCOUNT_TYPES] }),
    getPocketsOverview(user.id),
    getFundsOverview(user.id),
    listTransactions(user.id, transactionFiltersSchema.parse({ from, to })),
  ]);
  const cash = accounts.filter((a) => a.currency === "COP").reduce((s, a) => s + a.balance, 0);

  return (
    <>
      <PageHeader
        title={`Hola, ${user.displayName}`}
        description={`Resumen de ${formatMonth(month)}. El tablero completo con gráficas llega en la Fase 9.`}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Ingresos del mes" value={<Amount value={thisMonth.totals.income} />} icon={TrendingUp} tone="income" />
        <StatCard label="Gastos del mes" value={<Amount value={thisMonth.totals.expense} />} icon={TrendingDown} tone="expense" />
        <StatCard label="Cuentas y efectivo" value={<Amount value={cash} />} icon={Wallet} hint="Solo COP" />
        <StatCard
          label="Cajitas"
          value={<Amount value={pockets.totalBalance} />}
          icon={PiggyBank}
          tone="neutral"
          hint={
            <>
              ≈ <Amount value={pockets.totalEstimated} /> estimado hoy
            </>
          }
        />
        <StatCard label="Fondos" value={<Amount value={funds.totalBalance} />} icon={LineChart} tone="neutral" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Accesos rápidos</CardTitle>
          <CardDescription>Usa el botón “Registrar” para anotar un ingreso, gasto o transferencia.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SHORTCUTS.map((s) => (
            <Link
              key={s.href}
              href={s.href}
              className="hover:bg-muted flex items-center gap-3 rounded-xl border p-3 transition-colors"
            >
              <span className="bg-accent text-accent-foreground grid size-10 shrink-0 place-items-center rounded-xl">
                <s.icon className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block font-medium">{s.label}</span>
                <span className="text-muted-foreground block truncate text-xs">{s.description}</span>
              </span>
            </Link>
          ))}
        </CardContent>
      </Card>
    </>
  );
}
