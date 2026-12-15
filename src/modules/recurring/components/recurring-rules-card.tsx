import { CalendarClock, Pencil, Plus, Repeat } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Amount } from "@/components/amount";
import type {
  AccountChoice,
  CategoryChoice,
} from "@/components/forms/entity-selects";
import { formatDate } from "@/lib/dates";
import { FREQUENCY_LABELS } from "../domain/schedule";
import type { RecurringRuleSummary } from "../queries";
import {
  DeleteRecurringButton,
  RunRecurringNowButton,
  ToggleRecurringButton,
} from "./recurring-actions";
import { RecurringRuleDialog } from "./recurring-rule-dialog";

function StatusBadge({ rule }: { rule: RecurringRuleSummary }) {
  if (rule.active) return null;
  if (rule.finished) return <Badge variant="secondary">Terminado</Badge>;
  if (rule.account.archived)
    return <Badge variant="secondary">En pausa · cuenta archivada</Badge>;
  return <Badge variant="secondary">En pausa</Badge>;
}

/** Lista de recurrentes con crear, editar, pausar/reanudar, eliminar y "Poner al día". */
export function RecurringRulesCard({
  rules,
  accounts,
  categories,
  defaultAccountId,
}: {
  rules: RecurringRuleSummary[];
  accounts: AccountChoice[];
  categories: CategoryChoice[];
  defaultAccountId: string | null;
}) {
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <RecurringRuleDialog
          accounts={accounts}
          categories={categories}
          defaultAccountId={defaultAccountId}
          trigger={
            <Button size="sm" disabled={!accounts.length}>
              <Plus /> Nuevo recurrente
            </Button>
          }
        />
        {rules.some((r) => r.active) ? <RunRecurringNowButton /> : null}
        {!accounts.length ? (
          <p className="text-muted-foreground text-xs">
            Crea primero una cuenta de banco, billetera, efectivo o una cajita.
          </p>
        ) : null}
      </div>

      {rules.length ? (
        <ul className="divide-y">
          {rules.map((r) => (
            <li
              key={r.id}
              className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span className="bg-accent text-accent-foreground mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg">
                  <Repeat className="size-4" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    <span className="truncate">{r.name}</span>
                    <StatusBadge rule={r} />
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {r.type === "INCOME" ? "Ingreso" : "Gasto"} ·{" "}
                    {FREQUENCY_LABELS[r.frequency]} · {r.account.name}
                    {r.category ? ` · ${r.category.name}` : ""}
                    {r.endDate ? ` · hasta el ${formatDate(r.endDate)}` : ""}
                  </p>
                  {r.upcoming.length ? (
                    <p className="text-muted-foreground flex items-center gap-1 text-xs">
                      <CalendarClock className="size-3" aria-hidden /> Próximas:{" "}
                      {r.upcoming.map(formatDate).join(", ")}
                    </p>
                  ) : null}
                  {r.generatedCount ? (
                    <p className="text-muted-foreground text-xs">
                      {r.generatedCount}{" "}
                      {r.generatedCount === 1
                        ? "movimiento creado"
                        : "movimientos creados"}
                      {r.lastGenerated
                        ? ` · el último el ${formatDate(r.lastGenerated)}`
                        : ""}
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="flex items-center justify-between gap-1 sm:justify-end">
                <Amount
                  value={r.type === "INCOME" ? r.amount : -r.amount}
                  currency={r.currency}
                  signed
                  className="mr-2 font-medium"
                />
                <RecurringRuleDialog
                  accounts={accounts}
                  categories={categories}
                  initial={{
                    id: r.id,
                    name: r.name,
                    type: r.type,
                    amount: r.amount,
                    accountId: r.account.id,
                    categoryId: r.category?.id ?? null,
                    frequency: r.frequency,
                    nextDate: r.nextDate,
                    endDate: r.endDate,
                  }}
                  trigger={
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Editar ${r.name}`}
                      title="Editar"
                    >
                      <Pencil />
                    </Button>
                  }
                />
                {r.finished ? null : (
                  <ToggleRecurringButton
                    id={r.id}
                    name={r.name}
                    active={r.active}
                  />
                )}
                <DeleteRecurringButton id={r.id} name={r.name} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground text-sm">
          Aún no tienes recurrentes. Crea tu salario, el arriendo o tus
          suscripciones para no tener que registrarlos cada mes.
        </p>
      )}
    </div>
  );
}
