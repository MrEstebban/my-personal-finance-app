import { ArrowRight, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Amount } from "@/components/amount";
import type { AccountChoice } from "@/components/forms/entity-selects";
import type { InstitutionChoice } from "@/components/forms/institution-select";
import { formatDate } from "@/lib/dates";
import { formatPct, round2 } from "@/lib/money";
import type { CdtSummary } from "../queries";
import { RevertCdtButton } from "./cdt-actions";
import { RenewCdtDialog } from "./renew-cdt-dialog";

/** Historial de CDTs liquidados: cuánto llegó, a dónde y cuánto rindió. */
export function LiquidatedCdtList({
  cdts,
  institutions,
  accounts,
  renewId,
}: {
  cdts: CdtSummary[];
  institutions: InstitutionChoice[];
  accounts: AccountChoice[];
  /** CDT cuya renovación se abre sola (`?renovar=<id>`). */
  renewId?: string;
}) {
  return (
    <Card>
      <CardContent className="divide-y">
        {cdts.map((cdt) => {
          const netInterest = cdt.liquidation
            ? round2(
                cdt.liquidation.grossInterest - cdt.liquidation.withholding,
              )
            : 0;
          return (
            <div
              key={cdt.id}
              className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="truncate font-medium">
                  {cdt.name}
                  <span className="text-muted-foreground font-normal">
                    {" "}
                    · {cdt.institution?.name ?? "Sin entidad"}
                  </span>
                </p>
                <p className="text-muted-foreground flex flex-wrap items-center gap-x-1 text-xs">
                  {cdt.liquidatedAt ? (
                    <>Liquidado el {formatDate(cdt.liquidatedAt)}</>
                  ) : (
                    "Liquidado"
                  )}
                  {cdt.liquidation?.destination ? (
                    <>
                      <ArrowRight className="size-3" aria-label="hacia" />{" "}
                      {cdt.liquidation.destination.name}
                    </>
                  ) : null}
                  <span>
                    · {formatPct(cdt.rateEa)} E.A. · {cdt.termDays} días
                  </span>
                </p>
                {cdt.renewedTo ? (
                  <p className="text-muted-foreground flex items-center gap-1 text-xs">
                    <RefreshCw className="size-3" aria-hidden /> Renovado en{" "}
                    {cdt.renewedTo.name}
                  </p>
                ) : null}
              </div>
              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <div className="text-left sm:text-right">
                  <Amount
                    value={cdt.liquidation?.received ?? 0}
                    className="font-medium"
                  />
                  <p className="text-muted-foreground text-xs">
                    Intereses netos <Amount value={netInterest} signed />
                  </p>
                </div>
                {cdt.renewedTo ? null : (
                  <RenewCdtDialog
                    cdt={cdt}
                    institutions={institutions}
                    accounts={accounts}
                    autoOpen={cdt.id === renewId}
                    trigger={
                      <Button size="sm" variant="outline">
                        <RefreshCw /> Renovar
                      </Button>
                    }
                  />
                )}
                <RevertCdtButton id={cdt.id} name={cdt.name} />
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
