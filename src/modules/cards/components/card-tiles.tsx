import Link from "next/link";
import { CreditCard, FileText, HandCoins } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Amount } from "@/components/amount";
import type { AccountChoice } from "@/components/forms/entity-selects";
import type { InstitutionChoice } from "@/components/forms/institution-select";
import { formatDate, type IsoDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { CardStatementRow, CardSummary } from "../queries";
import { CardActions } from "./card-actions";
import { cardLabel, EstimatedBadge, StatementStatusBadge } from "./card-status";
import { paymentPreview, statementChoices } from "./card-view";
import { PayCardDialog } from "./pay-card-dialog";
import { StatementDialog } from "./statement-dialog";

/** Botones principales de una tarjeta de crédito: pagar y registrar extracto. */
export function CreditCardQuickActions({
  card,
  accounts,
  today,
  statements,
}: {
  card: CardSummary;
  accounts: AccountChoice[];
  today: IsoDate;
  statements?: CardStatementRow[];
}) {
  const credit = card.credit!;
  return (
    <div className="flex flex-wrap gap-2">
      <PayCardDialog
        card={card}
        preview={paymentPreview(credit, today)}
        accounts={accounts}
        trigger={
          <Button size="sm">
            <HandCoins /> Pagar tarjeta
          </Button>
        }
      />
      <StatementDialog
        card={card}
        choices={statementChoices(credit, statements)}
        trigger={
          <Button size="sm" variant="outline">
            <FileText /> Registrar extracto
          </Button>
        }
      />
    </div>
  );
}

/** Barra del cupo usado (texto con el porcentaje; en rojo si se pasa del cupo). */
export function CreditLimitBar({ credit }: { credit: NonNullable<CardSummary["credit"]> }) {
  if (credit.creditLimit === null || credit.usedPct === null) {
    return <p className="text-xs text-muted-foreground">Sin cupo registrado</p>;
  }
  const over = credit.usedPct > 100;
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-muted-foreground">
          Disponible{" "}
          <Amount
            value={credit.available ?? 0}
            className={cn("font-medium", over ? "text-expense" : "text-foreground")}
          />
        </span>
        <span className="text-muted-foreground">
          {credit.usedPct.toLocaleString("es-CO")} % de <Amount value={credit.creditLimit} />
          {over ? " · sobre el cupo" : ""}
        </span>
      </div>
      <Progress
        value={Math.min(100, credit.usedPct)}
        className={cn("h-2 bg-quaternary/50", over && "[&>*]:bg-expense")}
        aria-label={`Cupo usado: ${credit.usedPct.toLocaleString("es-CO")} %`}
      />
    </div>
  );
}

/** Próximo pago: el extracto pendiente (o estimado) con su fecha límite, mínimo y estado. */
export function NextPaymentInfo({ card, today }: { card: CardSummary; today: IsoDate }) {
  const credit = card.credit!;
  const { statement } = paymentPreview(credit, today);
  const period = credit.currentPeriod;
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
      <div>
        <dt className="text-xs text-muted-foreground">Próximo corte</dt>
        <dd>{period ? formatDate(period.closingDate) : "—"}</dd>
      </div>
      {statement ? (
        <>
          <div>
            <dt className="text-xs text-muted-foreground">Fecha límite de pago</dt>
            <dd>{formatDate(statement.dueDate)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Extracto del {formatDate(statement.closingDate)}</dt>
            <dd>
              <Amount value={statement.statementBalance} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Pago mínimo</dt>
            <dd>{statement.minimumPayment !== null ? <Amount value={statement.minimumPayment} /> : "Sin registrar"}</dd>
          </div>
          <div className="col-span-2 flex flex-wrap items-center gap-2">
            <StatementStatusBadge status={statement.state.status} />
            {statement.estimated ? <EstimatedBadge /> : null}
            {statement.state.remaining > 0 && statement.state.paid > 0 ? (
              <span className="text-xs text-muted-foreground">
                Pagado <Amount value={statement.state.paid} /> · falta <Amount value={statement.state.remaining} />
              </span>
            ) : null}
          </div>
        </>
      ) : (
        <div>
          <dt className="text-xs text-muted-foreground">Fecha límite de pago</dt>
          <dd>{period ? formatDate(period.dueDate) : "—"}</dd>
        </div>
      )}
    </dl>
  );
}

export function CreditCardTile({
  card,
  accounts,
  institutions,
  today,
}: {
  card: CardSummary;
  accounts: AccountChoice[];
  institutions: InstitutionChoice[];
  today: IsoDate;
}) {
  const credit = card.credit!;
  return (
    <Card>
      <CardHeader>
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2">
            <span
              className="size-3 shrink-0 rounded-full"
              style={{ backgroundColor: card.institution?.color ?? "#a29aa8" }}
            />
            <Link href={`/tarjetas/${card.id}`} className="truncate hover:underline">
              {card.name}
            </Link>
          </CardTitle>
          <p className="mt-1 truncate text-xs text-muted-foreground">
            {[cardLabel(card), card.institution?.name].filter(Boolean).join(" · ")}
          </p>
        </div>
        <CardAction>
          <CardActions card={card} institutions={institutions} accounts={accounts} />
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div>
          <p className="text-xs text-muted-foreground">{credit.creditInFavor > 0 ? "Saldo a favor" : "Debes"}</p>
          <Amount
            value={credit.creditInFavor > 0 ? credit.creditInFavor : credit.debt}
            className="text-2xl font-semibold tracking-tight"
          />
          {credit.deferred > 0 ? (
            <p className="text-xs text-muted-foreground">
              <Amount value={credit.deferred} /> diferido a cuotas, aún sin facturar
            </p>
          ) : null}
        </div>
        <CreditLimitBar credit={credit} />
        <NextPaymentInfo card={card} today={today} />
      </CardContent>
      <CardFooter>
        <CreditCardQuickActions card={card} accounts={accounts} today={today} />
      </CardFooter>
    </Card>
  );
}

/** Fila compacta: débito (cuenta que debita y gasto del mes con ella) o una tarjeta de crédito archivada (deuda). */
export function CardRow({
  card,
  accounts,
  institutions,
}: {
  card: CardSummary;
  accounts: AccountChoice[];
  institutions: InstitutionChoice[];
}) {
  return (
    <div
      className={cn("flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0", card.archived && "opacity-70")}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
          <CreditCard className="size-4" />
        </span>
        <div className="min-w-0">
          <Link href={`/tarjetas/${card.id}`} className="block truncate font-medium hover:underline">
            {card.name}
          </Link>
          <p className="truncate text-xs text-muted-foreground">
            {cardLabel(card)} · {card.credit ? "Crédito" : `debita de ${card.account.name}`}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <div className="text-right">
          <Amount value={card.debit ? card.debit.spentThisMonth : (card.credit?.debt ?? 0)} className="font-medium" />
          <p className="text-xs text-muted-foreground">{card.debit ? "gastado este mes" : "de deuda"}</p>
        </div>
        <CardActions card={card} institutions={institutions} accounts={accounts} />
      </div>
    </div>
  );
}
