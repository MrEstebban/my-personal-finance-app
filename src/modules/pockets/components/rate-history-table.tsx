"use client";

import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ConfirmAction } from "@/components/confirm-action";
import { formatDate, type IsoDate } from "@/lib/dates";
import { formatPct } from "@/lib/money";
import { deletePocketRateAction } from "../actions";
import type { PocketRateRow } from "../queries";

/** Historial de tasas (de la más reciente a la más antigua). */
export function RateHistoryTable({ rates, today }: { rates: PocketRateRow[]; today: IsoDate }) {
  // La vigente es la primera con effectiveFrom <= hoy (vienen ordenadas desc).
  const currentId = rates.find((r) => r.effectiveFrom <= today)?.id;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Vigente desde</TableHead>
          <TableHead className="text-right">Tasa E.A.</TableHead>
          <TableHead className="w-10">
            <span className="sr-only">Acciones</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rates.map((r) => (
          <TableRow key={r.id}>
            <TableCell>
              <span className="flex items-center gap-2">
                {formatDate(r.effectiveFrom)}
                {r.id === currentId ? <Badge variant="secondary">Vigente</Badge> : null}
                {r.effectiveFrom > today ? <Badge variant="outline">Programada</Badge> : null}
              </span>
            </TableCell>
            <TableCell className="tabular text-right font-medium">{formatPct(r.rateEa)}</TableCell>
            <TableCell>
              {rates.length > 1 ? (
                <ConfirmAction
                  title="¿Eliminar esta tasa?"
                  description={`Se borrará la tasa de ${formatPct(r.rateEa)} vigente desde el ${formatDate(r.effectiveFrom)}. La estimación se recalcula con las demás.`}
                  confirmLabel="Eliminar"
                  successMessage="Tasa eliminada"
                  onConfirm={() => deletePocketRateAction({ id: r.id })}
                  trigger={
                    <Button variant="ghost" size="icon-sm" aria-label="Eliminar tasa">
                      <Trash2 />
                    </Button>
                  }
                />
              ) : null}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
