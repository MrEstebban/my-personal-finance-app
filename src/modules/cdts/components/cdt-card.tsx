import { CalendarClock, Clock, HandCoins, Pencil, PiggyBank, RefreshCw, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Amount } from "@/components/amount";
import type { AccountChoice } from "@/components/forms/entity-selects";
import type { InstitutionChoice } from "@/components/forms/institution-select";
import { formatDate, todayIso } from "@/lib/dates";
import { formatMoney, formatPct } from "@/lib/money";
import { elapsedDays, INTEREST_PAYMENT_LABELS } from "../domain/cdt";
import type { CdtSummary } from "../queries";
import { DeleteCdtButton, RevertInterestPaymentButton } from "./cdt-actions";
import { CdtFormDialog } from "./cdt-form-dialog";
import { LiquidateCdtDialog } from "./liquidate-cdt-dialog";
import { RegisterInterestDialog } from "./register-interest-dialog";

/** Días antes del vencimiento en que se avisa "Vence pronto". */
const SOON_DAYS = 15;

function days(n: number) {
  return `${n} ${n === 1 ? "día" : "días"}`;
}

/** Estado con ícono + texto (nunca solo color). */
export function CdtStatusBadge({ cdt }: { cdt: Pick<CdtSummary, "displayStatus" | "daysLeft"> }) {
  if (cdt.displayStatus === "MATURED") {
    return (
      <Badge>
        <TriangleAlert aria-hidden /> Vencido — pendiente por liquidar
      </Badge>
    );
  }
  if (cdt.daysLeft <= SOON_DAYS) {
    return (
      <Badge variant="outline">
        <CalendarClock aria-hidden /> Vence pronto
      </Badge>
    );
  }
  return (
    <Badge variant="outline">
      <Clock aria-hidden /> Vigente
    </Badge>
  );
}

/** Tarjeta de un CDT activo (vigente o vencido sin liquidar). */
export function CdtCard({
  cdt,
  institutions,
  accounts,
  defaultAccountId,
}: {
  cdt: CdtSummary;
  institutions: InstitutionChoice[];
  accounts: AccountChoice[];
  defaultAccountId: string | null;
}) {
  const matured = cdt.displayStatus === "MATURED";
  const elapsed = elapsedDays(cdt.startDate, cdt.termDays, todayIso());
  const timing = matured
    ? cdt.daysLeft === 0
      ? "Vence hoy"
      : `Venció hace ${days(-cdt.daysLeft)}`
    : `${cdt.daysLeft === 1 ? "Falta" : "Faltan"} ${days(cdt.daysLeft)}`;

  return (
    <Card>
      <CardHeader className="gap-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="truncate">{cdt.name}</CardTitle>
            <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: cdt.institution?.color ?? "#a29aa8" }}
              />
              {cdt.institution?.name ?? "Sin entidad"}
              {cdt.certificateNumber ? ` · Cert. ${cdt.certificateNumber}` : ""}
            </p>
          </div>
          <CdtStatusBadge cdt={cdt} />
        </div>
        <Amount value={cdt.principal} className="text-2xl font-semibold tracking-tight" />
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground">
              Día {elapsed} de {cdt.termDays}
            </span>
            <span className="font-medium">{timing}</span>
          </div>
          <Progress
            value={cdt.elapsedPct}
            className="h-2 bg-quaternary/50"
            aria-label={`Avance del plazo: ${formatPct(cdt.elapsedPct, 0)}`}
          />
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Tasa</dt>
            <dd className="tabular">{formatPct(cdt.rateEa)} E.A.</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Vence</dt>
            <dd className="tabular">{formatDate(cdt.maturityDate)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">
              {cdt.periodic ? "Intereses causados sin recibir" : "Intereses causados a hoy"}
            </dt>
            <dd title="Brutos, antes de retención">
              <Amount value={cdt.accruedInterest} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Intereses netos al final</dt>
            <dd>
              <Amount value={cdt.net} signed />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">
              {cdt.interestPayments.length ? "Por recibir al liquidar" : "Total a recibir"}
            </dt>
            <dd className="font-medium">
              <Amount value={cdt.interestPayments.length ? cdt.remainingTotal : cdt.total} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Pago de intereses</dt>
            <dd>
              {INTEREST_PAYMENT_LABELS[cdt.interestPayment]}
              {cdt.periodic ? (
                <span className="text-xs text-muted-foreground"> · {formatMoney(cdt.periodic.netPerPeriod)} netos</span>
              ) : null}
            </dd>
          </div>
        </dl>

        {cdt.periodic ? (
          <section aria-label="Pagos de intereses" className="grid gap-1.5 rounded-lg border p-3 text-sm">
            <p className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>Pagos de intereses recibidos</span>
              <span>
                {cdt.interestPayments.length} de {cdt.periodic.periods}
              </span>
            </p>
            {cdt.interestPayments.length ? (
              <ul className="grid gap-1">
                {cdt.interestPayments.map((p) => (
                  <li key={p.date} className="flex items-center justify-between gap-2">
                    <span className="tabular">{formatDate(p.date)}</span>
                    <span className="flex items-center gap-1">
                      <Amount value={p.net} signed />
                      <RevertInterestPaymentButton cdtId={cdt.id} date={p.date} net={p.net} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">
                {cdt.nextInterestPayment
                  ? `El primero es el ${formatDate(cdt.nextInterestPayment.date)}.`
                  : "Los intereses se reciben al liquidar."}
              </p>
            )}
          </section>
        ) : null}

        <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          <span>
            Abierto el {formatDate(cdt.startDate)} · {days(cdt.termDays)}
          </span>
          {cdt.autoRenew ? (
            <span className="inline-flex items-center gap-1">
              · <RefreshCw className="size-3" aria-hidden /> Renovación automática
            </span>
          ) : null}
        </p>

        <div className="flex flex-wrap gap-2">
          <LiquidateCdtDialog
            cdt={cdt}
            accounts={accounts}
            defaultAccountId={defaultAccountId}
            trigger={
              <Button size="sm" variant={matured ? "default" : "outline"}>
                <HandCoins /> Liquidar
              </Button>
            }
          />
          {cdt.periodic && !matured ? (
            <RegisterInterestDialog
              cdt={cdt}
              accounts={accounts}
              defaultAccountId={defaultAccountId}
              trigger={
                <Button size="sm" variant="outline">
                  <PiggyBank /> Registrar intereses
                </Button>
              }
            />
          ) : null}
          <CdtFormDialog
            institutions={institutions}
            initial={{
              id: cdt.id,
              name: cdt.name,
              institutionId: cdt.institution?.id ?? "",
              principal: cdt.principal,
              startDate: cdt.startDate,
              termDays: cdt.termDays,
              rateEa: cdt.rateEa,
              interestPayment: cdt.interestPayment,
              withholdingPct: cdt.withholdingPct,
              certificateNumber: cdt.certificateNumber,
              autoRenew: cdt.autoRenew,
              notes: cdt.notes,
            }}
            trigger={
              <Button size="sm" variant="outline">
                <Pencil /> Editar
              </Button>
            }
          />
          <DeleteCdtButton id={cdt.id} name={cdt.name} />
        </div>
      </CardContent>
    </Card>
  );
}
