"use client";

import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Amount } from "@/components/amount";
import { ConfirmAction } from "@/components/confirm-action";
import { formatDate } from "@/lib/dates";
import { formatPct } from "@/lib/money";
import { deleteFundSnapshotAction } from "../actions";
import type { FundSnapshotRow } from "../queries";
import { SnapshotDialog } from "./snapshot-dialog";

/** Historial de extractos (del más reciente al más antiguo) con editar/borrar. */
export function SnapshotTable({
  fund,
  snapshots,
}: {
  fund: { id: string; name: string; balance: number };
  snapshots: FundSnapshotRow[];
}) {
  const rows = [...snapshots].reverse();
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Fecha</TableHead>
          <TableHead className="text-right">Saldo</TableHead>
          <TableHead className="text-right">Rendimiento</TableHead>
          <TableHead className="text-right">E.A. extracto</TableHead>
          <TableHead className="text-right" title="Calculada entre extractos descontando aportes y retiros">
            E.A. implícita
          </TableHead>
          <TableHead className="w-20">
            <span className="sr-only">Acciones</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((s) => (
          <TableRow key={s.id}>
            <TableCell className="tabular">{formatDate(s.date)}</TableCell>
            <TableCell className="text-right">
              <Amount value={s.balance} />
            </TableCell>
            <TableCell className="text-right">
              <Amount value={s.yieldAmount} signed />
            </TableCell>
            <TableCell className="tabular text-right">{s.rateEa === null ? "—" : formatPct(s.rateEa)}</TableCell>
            <TableCell className="tabular text-muted-foreground text-right">
              {s.impliedEa === null ? "—" : formatPct(s.impliedEa)}
            </TableCell>
            <TableCell>
              <div className="flex justify-end gap-1">
                <SnapshotDialog
                  fund={fund}
                  defaultDate={s.date}
                  initial={{
                    date: s.date,
                    balance: s.balance,
                    rateEa: s.rateEa,
                    accumulatedReturns: s.accumulatedReturns,
                    totalContributions: s.totalContributions,
                    totalWithdrawals: s.totalWithdrawals,
                  }}
                  trigger={
                    <Button variant="ghost" size="icon-sm" aria-label={`Editar extracto del ${formatDate(s.date)}`}>
                      <Pencil />
                    </Button>
                  }
                />
                <ConfirmAction
                  title={`¿Eliminar el extracto del ${formatDate(s.date)}?`}
                  description="También se borra el rendimiento que generó, y se recalculan los extractos posteriores."
                  confirmLabel="Eliminar"
                  successMessage="Extracto eliminado"
                  onConfirm={() => deleteFundSnapshotAction({ snapshotId: s.id })}
                  trigger={
                    <Button variant="ghost" size="icon-sm" aria-label={`Eliminar extracto del ${formatDate(s.date)}`}>
                      <Trash2 />
                    </Button>
                  }
                />
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
