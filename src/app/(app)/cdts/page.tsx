import type { Metadata } from "next";
import {
  CircleCheck,
  HandCoins,
  Plus,
  ScrollText,
  Sparkles,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Amount } from "@/components/amount";
import { EmptyState } from "@/components/empty-state";
import { StatCard } from "@/components/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { formatDate } from "@/lib/dates";
import { round2 } from "@/lib/money";
import { requireUser } from "@/modules/auth/session";
import { listAccountOptions } from "@/modules/accounts/queries";
import { listInstitutions } from "@/modules/institutions/service";
import { listCdts, type CdtSummary } from "@/modules/cdts/queries";
import { CdtCard } from "@/modules/cdts/components/cdt-card";
import { CdtFormDialog } from "@/modules/cdts/components/cdt-form-dialog";
import { LiquidatedCdtList } from "@/modules/cdts/components/liquidated-cdt-list";

export const metadata: Metadata = { title: "CDTs" };

const sum = (items: CdtSummary[], pick: (c: CdtSummary) => number) =>
  round2(items.reduce((s, c) => s + pick(c), 0));

export default async function CdtsPage({ searchParams }: PageProps<"/cdts">) {
  const user = await requireUser();
  const { renovar } = await searchParams;
  const [cdts, institutions, accounts] = await Promise.all([
    listCdts(user.id),
    listInstitutions(user.id),
    listAccountOptions(user.id),
  ]);
  const institutionChoices = institutions.map((i) => ({
    id: i.id,
    name: i.name,
    color: i.color,
  }));
  // listCdts ya viene ordenado: activos por vencimiento, liquidados del más reciente al más antiguo.
  const active = cdts.filter((c) => c.status === "ACTIVE");
  const liquidated = cdts.filter((c) => c.status === "LIQUIDATED");
  const matured = active.filter((c) => c.displayStatus === "MATURED");
  const next = active.find((c) => c.displayStatus === "ACTIVE");
  const received = sum(liquidated, (c) =>
    c.liquidation ? c.liquidation.grossInterest - c.liquidation.withholding : 0,
  );

  const newButton = (
    <CdtFormDialog
      institutions={institutionChoices}
      accounts={accounts}
      trigger={
        <Button>
          <Plus /> Nuevo CDT
        </Button>
      }
    />
  );

  return (
    <>
      <PageHeader
        title="CDTs"
        description="Certificados de depósito a término en tus bancos: cuánto llevas causado, cuándo vencen y cuánto vas a recibir."
        actions={newButton}
      />

      {cdts.length === 0 ? (
        <Card>
          <EmptyState
            icon={ScrollText}
            title="Aún no tienes CDTs"
            description="Registra un CDT que ya tengas o ábrelo desde una de tus cuentas. La app calcula el vencimiento, la retención y el interés neto."
            action={newButton}
          />
        </Card>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Invertido en CDTs activos"
              value={<Amount value={sum(active, (c) => c.principal)} />}
              icon={Wallet}
              hint={
                active.length
                  ? `${active.length} ${active.length === 1 ? "CDT" : "CDTs"}${next ? ` · el próximo vence el ${formatDate(next.maturityDate)}` : ""}`
                  : "Sin CDTs activos"
              }
            />
            <StatCard
              label="Intereses causados a hoy"
              value={<Amount value={sum(active, (c) => c.accruedInterest)} />}
              icon={Sparkles}
              tone="income"
              hint="Brutos, antes de retención"
            />
            <StatCard
              label="Intereses netos al vencimiento"
              value={<Amount value={sum(active, (c) => c.net)} />}
              icon={HandCoins}
              tone="income"
              hint="De los CDTs activos, ya con retención"
            />
            <StatCard
              label="Intereses ya recibidos"
              value={<Amount value={received} />}
              icon={CircleCheck}
              tone="neutral"
              hint="De CDTs liquidados, netos"
            />
          </div>

          {matured.length ? (
            <div
              role="status"
              className="bg-accent text-accent-foreground mb-6 flex items-start gap-3 rounded-xl border p-4 text-sm"
            >
              <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
              <p>
                <strong>
                  {matured.length === 1
                    ? "Tienes 1 CDT vencido pendiente por liquidar"
                    : `Tienes ${matured.length} CDTs vencidos pendientes por liquidar`}
                  :
                </strong>{" "}
                {matured.map((c) => c.name).join(", ")}. Cuando el banco te
                pague, liquídalo para registrar los intereses y a dónde llegó el
                dinero.
              </p>
            </div>
          ) : null}

          <section aria-labelledby="cdts-active">
            <h2 id="cdts-active" className="mb-3 text-sm font-medium">
              Activos
            </h2>
            {active.length ? (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {active.map((cdt) => (
                  <CdtCard
                    key={cdt.id}
                    cdt={cdt}
                    institutions={institutionChoices}
                    accounts={accounts}
                    defaultAccountId={user.defaultAccountId}
                  />
                ))}
              </div>
            ) : (
              <Card className="text-muted-foreground px-6 py-8 text-center text-sm">
                No tienes CDTs activos. Usa “Nuevo CDT” para registrar uno.
              </Card>
            )}
          </section>

          {liquidated.length ? (
            <section aria-labelledby="cdts-liquidated" className="mt-8">
              <h2
                id="cdts-liquidated"
                className="text-muted-foreground mb-3 text-sm font-medium"
              >
                Liquidados
              </h2>
              <LiquidatedCdtList
                cdts={liquidated}
                institutions={institutionChoices}
                accounts={accounts}
                renewId={typeof renovar === "string" ? renovar : undefined}
              />
            </section>
          ) : null}
        </>
      )}
    </>
  );
}
