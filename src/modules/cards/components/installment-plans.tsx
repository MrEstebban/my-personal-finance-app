"use client";

import { useState, type ReactNode } from "react";
import { CheckCircle2, Loader2, MoreHorizontal, Pencil, RotateCcw, TableProperties, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Amount } from "@/components/amount";
import { ConfirmAction } from "@/components/confirm-action";
import { Field } from "@/components/forms/field";
import { useFormAction } from "@/hooks/use-form-action";
import { formatDate, todayIso, type IsoDate } from "@/lib/dates";
import { formatMoney, formatPct, round2 } from "@/lib/money";
import { deleteInstallmentPlanAction, settleInstallmentPlanAction } from "../actions";
import { INSTALLMENT_METHOD_LABELS } from "../domain/installments";
import type { InstallmentPlanView } from "../queries";
import { settleInstallmentPlanInput } from "../schemas";
import { InstallmentPlanDialog } from "./installment-plan-dialog";

/** Compras diferidas a cuotas de una tarjeta: cuotas facturadas, tasa, próxima cuota y capital por facturar. */
export function InstallmentPlansTable({
  card,
  plans,
  today,
}: {
  card: { id: string; name: string; archived: boolean };
  plans: InstallmentPlanView[];
  today: IsoDate;
}) {
  if (!plans.length) {
    return (
      <p className="text-sm text-muted-foreground">
        Ninguna compra diferida. Si el banco te difirió una compra a cuotas, regístrala aquí: así el extracto cuadra con
        el del banco y los intereses quedan registrados.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Compra</TableHead>
            <TableHead className="text-right">Valor</TableHead>
            <TableHead>Cuotas</TableHead>
            <TableHead>Tasa</TableHead>
            <TableHead>Próxima cuota</TableHead>
            <TableHead className="text-right">Por facturar</TableHead>
            <TableHead className="w-10">
              <span className="sr-only">Acciones</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {plans.map((p) => (
            <TableRow key={p.id}>
              <TableCell>
                <span className="block font-medium">{p.description}</span>
                <span className="block text-xs text-muted-foreground">
                  {formatDate(p.purchaseDate)} · {INSTALLMENT_METHOD_LABELS[p.method]}
                </span>
              </TableCell>
              <TableCell className="text-right">
                <Amount value={p.amount} />
              </TableCell>
              <TableCell className="min-w-32">
                <InstallmentProgress plan={p} />
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {p.rateEa === 0 ? (
                  "Sin intereses"
                ) : (
                  <>
                    {formatPct(p.rateEa)} E.A.
                    <span className="block text-xs text-muted-foreground">{formatPct(p.monthlyRatePct, 4)} M.V.</span>
                  </>
                )}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {p.status.next ? (
                  <>
                    <Amount value={p.status.next.payment} />
                    <span className="block text-xs text-muted-foreground">
                      Cuota {p.status.next.number} · corte {formatDate(p.status.next.closingDate)}
                    </span>
                  </>
                ) : (
                  "—"
                )}
              </TableCell>
              <TableCell className="text-right">
                <Amount value={p.status.unbilledPrincipal} />
              </TableCell>
              <TableCell>
                <PlanActions card={card} plan={p} today={today} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function InstallmentProgress({ plan }: { plan: InstallmentPlanView }) {
  const { billedCount } = plan.status;
  if (plan.settledOn) {
    return (
      <span className="grid gap-1 text-sm">
        <Badge variant="secondary">Pagada por anticipado</Badge>
        <span className="text-xs text-muted-foreground">
          {billedCount} de {plan.installments} facturadas · {formatDate(plan.settledOn)}
        </span>
      </span>
    );
  }
  return (
    <span className="grid gap-1 text-sm">
      <span>
        {billedCount} de {plan.installments} facturadas
      </span>
      <Progress
        value={(billedCount / plan.installments) * 100}
        aria-label={`${billedCount} de ${plan.installments} cuotas facturadas`}
      />
    </span>
  );
}

function PlanActions({
  card,
  plan,
  today,
}: {
  card: { id: string; name: string; archived: boolean };
  plan: InstallmentPlanView;
  today: IsoDate;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Acciones de ${plan.description}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <AmortizationDialog
          plan={plan}
          today={today}
          trigger={
            <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
              <TableProperties /> Tabla de amortización
            </DropdownMenuItem>
          }
        />
        {!card.archived ? (
          <>
            <InstallmentPlanDialog
              card={card}
              plan={plan}
              trigger={
                <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                  <Pencil /> Cambiar cuotas o tasa
                </DropdownMenuItem>
              }
            />
            {plan.settledOn ? (
              <DropdownMenuItem
                onSelect={async () => {
                  const r = await settleInstallmentPlanAction({ id: plan.id, date: null });
                  if (r.ok) toast.success("Las cuotas siguen vigentes");
                  else toast.error(r.error);
                }}
              >
                <RotateCcw /> Deshacer pago anticipado
              </DropdownMenuItem>
            ) : plan.status.next ? (
              <SettleDialog
                plan={plan}
                trigger={
                  <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                    <CheckCircle2 /> Ya la pagué completa
                  </DropdownMenuItem>
                }
              />
            ) : null}
            <DropdownMenuSeparator />
            <ConfirmAction
              title="¿Dejar de diferir esta compra?"
              description="La compra se factura completa otra vez y se borran los intereses de sus cuotas. La compra no se borra."
              confirmLabel="Dejar de diferir"
              successMessage="La compra ya no está diferida"
              onConfirm={() => deleteInstallmentPlanAction({ id: plan.id })}
              trigger={
                <DropdownMenuItem variant="destructive" onSelect={(e) => e.preventDefault()}>
                  <Trash2 /> Dejar de diferir
                </DropdownMenuItem>
              }
            />
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Tabla de amortización con el corte de cada cuota y cuáles ya se facturaron. */
function AmortizationDialog({
  plan,
  today,
  trigger,
}: {
  plan: InstallmentPlanView;
  today: IsoDate;
  trigger: ReactNode;
}) {
  const rows = plan.schedule;
  const active = rows.filter((r) => !r.cancelled);
  const total = (pick: (r: (typeof rows)[number]) => number) => round2(active.reduce((sum, r) => sum + pick(r), 0));
  return (
    <Dialog>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Tabla de amortización</DialogTitle>
          <DialogDescription>
            {plan.description} · {formatMoney(plan.amount)} a {plan.installments} cuotas ·{" "}
            {plan.rateEa === 0 ? "sin intereses" : `${formatPct(plan.rateEa)} E.A.`} ·{" "}
            {INSTALLMENT_METHOD_LABELS[plan.method].toLowerCase()}. El banco puede calcular la primera cuota por días:
            si sus intereses no cuadran, borra el de la app en Movimientos y registra el del banco con “Cargo del
            banco”.
          </DialogDescription>
        </DialogHeader>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>Corte</TableHead>
                <TableHead className="text-right">Capital</TableHead>
                <TableHead className="text-right">Intereses</TableHead>
                <TableHead className="text-right">Cuota</TableHead>
                <TableHead className="text-right">Saldo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.number} className={r.cancelled ? "text-muted-foreground line-through" : undefined}>
                  <TableCell>{r.number}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatDate(r.closingDate)}
                    {!r.cancelled && r.closingDate <= today ? (
                      <span className="block text-xs text-muted-foreground">Facturada</span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right">
                    <Amount value={r.principal} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Amount value={r.interest} />
                  </TableCell>
                  <TableCell className="text-right font-medium">
                    <Amount value={r.payment} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Amount value={r.balance} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={2}>Total</TableCell>
                <TableCell className="text-right">
                  <Amount value={total((r) => r.principal)} />
                </TableCell>
                <TableCell className="text-right">
                  <Amount value={total((r) => r.interest)} />
                </TableCell>
                <TableCell className="text-right">
                  <Amount value={total((r) => r.payment)} />
                </TableCell>
                <TableCell />
              </TableRow>
            </TableFooter>
          </Table>
        </div>
        {plan.settledOn ? (
          <p className="text-sm text-muted-foreground">
            Pagada por anticipado el {formatDate(plan.settledOn)}: las cuotas tachadas ya no se facturan.
          </p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** "Ya la pagué completa": desde esa fecha no se facturan más cuotas ni intereses (el pago se registra con Pagar). */
function SettleDialog({ plan, trigger }: { plan: InstallmentPlanView; trigger: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Pagar por anticipado</DialogTitle>
          <DialogDescription>
            Si le pagaste al banco lo que faltaba de “{plan.description}” ({formatMoney(plan.status.unbilledPrincipal)}{" "}
            por facturar), desde ese día no se facturan más cuotas ni intereses. Registra el pago con{" "}
            <strong>Pagar</strong> (Abono o Pago total de la deuda).
          </DialogDescription>
        </DialogHeader>
        {open ? <SettleForm planId={plan.id} onDone={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function SettleForm({ planId, onDone }: { planId: string; onDone: () => void }) {
  const form = useFormAction(settleInstallmentPlanInput, settleInstallmentPlanAction, {
    initial: { id: planId, date: todayIso() },
    successMessage: "Compra marcada como pagada",
    onSuccess: onDone,
  });
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <Field label="Fecha del pago" htmlFor="ip-settled" error={form.errors.date}>
        <Input
          id="ip-settled"
          type="date"
          value={form.values.date ?? ""}
          onChange={(e) => form.set("date", e.target.value)}
        />
      </Field>
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Marcar como pagada
      </Button>
    </form>
  );
}
