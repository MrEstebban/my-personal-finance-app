import Link from "next/link";
import { ArrowDownToLine, ArrowUpFromLine, Percent, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Amount } from "@/components/amount";
import type { AccountChoice } from "@/components/forms/entity-selects";
import type { InstitutionChoice } from "@/components/forms/institution-select";
import { formatDate } from "@/lib/dates";
import { formatPct } from "@/lib/money";
import { MoveMoneyDialog } from "@/modules/transactions/components/move-money-dialog";
import type { PocketSummary } from "../queries";
import { GoalBar } from "./goal-bar";
import { PocketActions } from "./pocket-actions";
import { PocketRateDialog } from "./pocket-rate-dialog";
import { RegisterYieldDialog } from "./register-yield-dialog";

/** Botones principales de una cajita (se usan en la tarjeta y en el detalle). */
export function PocketQuickActions({ pocket, accounts }: { pocket: PocketSummary; accounts: AccountChoice[] }) {
  const target = { id: pocket.id, name: pocket.name, currency: pocket.currency };
  return (
    <div className="flex flex-wrap gap-2">
      <MoveMoneyDialog
        target={target}
        direction="in"
        accounts={accounts}
        trigger={
          <Button size="sm">
            <ArrowDownToLine /> Agregar dinero
          </Button>
        }
      />
      <MoveMoneyDialog
        target={target}
        direction="out"
        accounts={accounts}
        trigger={
          <Button size="sm" variant="outline">
            <ArrowUpFromLine /> Retirar
          </Button>
        }
      />
      <RegisterYieldDialog
        pocket={pocket}
        trigger={
          <Button size="sm" variant="secondary">
            <Sparkles /> Registrar rendimientos
          </Button>
        }
      />
      <PocketRateDialog
        pocket={pocket}
        trigger={
          <Button size="sm" variant="ghost">
            <Percent /> Cambiar tasa
          </Button>
        }
      />
    </div>
  );
}

export function PocketCard({
  pocket,
  accounts,
  institutions,
}: {
  pocket: PocketSummary;
  accounts: AccountChoice[];
  institutions: InstitutionChoice[];
}) {
  const subtitle = [pocket.institution?.name, pocket.parentAccount ? `en ${pocket.parentAccount.name}` : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <Card>
      <CardHeader>
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2">
            <span
              className="size-3 shrink-0 rounded-full"
              style={{ backgroundColor: pocket.institution?.color ?? "#a29aa8" }}
            />
            <Link href={`/cajitas/${pocket.id}`} className="truncate hover:underline">
              {pocket.name}
            </Link>
          </CardTitle>
          {subtitle ? <p className="mt-1 truncate text-xs text-muted-foreground">{subtitle}</p> : null}
        </div>
        <CardAction className="flex items-center gap-1">
          {pocket.rateEa !== null ? (
            <Badge variant="secondary" title="Tasa efectiva anual vigente">
              {formatPct(pocket.rateEa)} E.A.
            </Badge>
          ) : (
            <Badge variant="outline">Sin tasa</Badge>
          )}
          <PocketActions pocket={pocket} institutions={institutions} accounts={accounts} />
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div>
          <Amount value={pocket.balance} currency={pocket.currency} className="text-2xl font-semibold tracking-tight" />
          <p className="mt-0.5 text-xs text-muted-foreground">
            ≈{" "}
            <Amount
              value={pocket.estimatedBalance}
              currency={pocket.currency}
              className="font-medium text-foreground"
            />{" "}
            estimado hoy
            {pocket.accruedYield ? (
              <>
                {" "}
                (<Amount value={pocket.accruedYield} currency={pocket.currency} signed /> desde el{" "}
                {formatDate(pocket.baselineDate)})
              </>
            ) : null}
          </p>
        </div>
        {pocket.goal && pocket.goalAmount ? (
          <GoalBar goal={pocket.goal} goalAmount={pocket.goalAmount} goalDate={pocket.goalDate} />
        ) : null}
      </CardContent>
      <CardFooter>
        <PocketQuickActions pocket={pocket} accounts={accounts} />
      </CardFooter>
    </Card>
  );
}
