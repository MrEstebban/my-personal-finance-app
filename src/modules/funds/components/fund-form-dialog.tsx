"use client";

import { useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/forms/field";
import { MoneyInput } from "@/components/forms/money-input";
import { AccountSelect, type AccountChoice } from "@/components/forms/entity-selects";
import { InstitutionSelect, type InstitutionChoice } from "@/components/forms/institution-select";
import { useFormAction } from "@/hooks/use-form-action";
import { todayIso } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { DecimalInput } from "@/components/forms/decimal-input";
import { createFundAction, updateFundAction } from "../actions";
import { fundInput, RISK_PROFILE_LABELS, RISK_PROFILES, updateFundInput, type RiskProfileValue } from "../schemas";

export type FundFormValues = {
  id: string;
  name: string;
  institutionId: string | null;
  fundName: string | null;
  riskProfile: RiskProfileValue;
  annualFeePct: number | null;
  notes: string | null;
};

export function FundFormDialog({
  trigger,
  institutions,
  accounts,
  initial,
}: {
  trigger: ReactNode;
  institutions: InstitutionChoice[];
  /** Cuentas desde donde se puede fondear (solo al crear). */
  accounts?: AccountChoice[];
  initial?: FundFormValues;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{initial ? "Editar fondo" : "Nuevo fondo de inversión"}</DialogTitle>
          <DialogDescription>
            Los datos están en el extracto o en la ficha técnica del fondo (perfil de riesgo y comisión de
            administración).
          </DialogDescription>
        </DialogHeader>
        {open ? (
          initial ? (
            <EditFundForm institutions={institutions} initial={initial} onDone={() => setOpen(false)} />
          ) : (
            <CreateFundForm institutions={institutions} accounts={accounts ?? []} onDone={() => setOpen(false)} />
          )
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

type CommonValues = {
  name?: string;
  institutionId?: string | null;
  fundName?: string | null;
  riskProfile?: RiskProfileValue;
  annualFeePct?: unknown;
  notes?: string | null;
};

function CommonFields({
  values: v,
  set,
  errors,
  institutions,
}: {
  values: CommonValues;
  set: (key: string, value: unknown) => void;
  errors: Record<string, string>;
  institutions: InstitutionChoice[];
}) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre" htmlFor="fund-name" error={errors.name}>
          <Input
            id="fund-name"
            placeholder="Ej. Fondo Renta Fija"
            value={v.name ?? ""}
            onChange={(e) => set("name", e.target.value)}
          />
        </Field>
        <Field label="Entidad" htmlFor="fund-institution">
          <InstitutionSelect
            id="fund-institution"
            institutions={institutions}
            value={v.institutionId}
            onChange={(id) => set("institutionId", id)}
          />
        </Field>
      </div>
      <Field label="Nombre oficial del fondo (opcional)" htmlFor="fund-official" hint="Como aparece en el extracto.">
        <Input
          id="fund-official"
          placeholder="Ej. FIC Renta Fija Plazo"
          value={v.fundName ?? ""}
          onChange={(e) => set("fundName", e.target.value)}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Perfil de riesgo" htmlFor="fund-risk">
          <Select value={v.riskProfile ?? "MODERATE"} onValueChange={(r) => set("riskProfile", r)}>
            <SelectTrigger id="fund-risk" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RISK_PROFILES.map((r) => (
                <SelectItem key={r} value={r}>
                  {RISK_PROFILE_LABELS[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Comisión anual (opcional)" htmlFor="fund-fee" error={errors.annualFeePct}>
          <DecimalInput
            id="fund-fee"
            suffix="%"
            placeholder="1,5"
            maxDecimals={3}
            value={v.annualFeePct as number | null | undefined}
            onChange={(n) => set("annualFeePct", n)}
          />
        </Field>
      </div>
    </>
  );
}

function CreateFundForm({
  institutions,
  accounts,
  onDone,
}: {
  institutions: InstitutionChoice[];
  accounts: AccountChoice[];
  onDone: () => void;
}) {
  const funding = accounts.filter((a) => a.currency === "COP" && a.type !== "FUND");
  const form = useFormAction(fundInput, createFundAction, {
    initial: {
      name: "",
      riskProfile: "MODERATE",
      openingMode: "balance",
      openingBalance: 0,
      openingDate: todayIso(),
      fundingAccountId: funding[0]?.id ?? null,
    },
    successMessage: "Fondo creado",
    onSuccess: onDone,
  });
  const v = form.values;
  const set = form.set as (key: string, value: unknown) => void;
  const mode = v.openingMode ?? "balance";

  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <CommonFields values={v} set={set} errors={form.errors} institutions={institutions} />

      <fieldset className="grid gap-3">
        <legend className="mb-2 text-sm font-medium">¿Cómo entra el dinero inicial?</legend>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Dinero inicial">
          {(
            [
              { value: "balance", label: "Ya tengo saldo" },
              { value: "transfer", label: "Lo fondeo ahora" },
            ] as const
          ).map((o) => (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={mode === o.value}
              onClick={() => set("openingMode", o.value)}
              className={cn(
                "rounded-lg border px-2 py-2 text-sm font-medium transition-colors",
                mode === o.value ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
        {mode === "balance" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Saldo actual" htmlFor="fund-opening" error={form.errors.openingBalance}>
              <MoneyInput
                id="fund-opening"
                value={v.openingBalance as number | undefined}
                onChange={(n) => set("openingBalance", n ?? 0)}
              />
            </Field>
            <Field label="A la fecha" htmlFor="fund-opening-date" error={form.errors.openingDate}>
              <Input
                id="fund-opening-date"
                type="date"
                value={v.openingDate ?? ""}
                onChange={(e) => set("openingDate", e.target.value)}
              />
            </Field>
          </div>
        ) : (
          <>
            <Field label="Desde la cuenta" htmlFor="fund-funding" error={form.errors.fundingAccountId}>
              <AccountSelect
                id="fund-funding"
                accounts={funding}
                value={v.fundingAccountId}
                onChange={(id) => set("fundingAccountId", id)}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Monto" htmlFor="fund-funding-amount" error={form.errors.fundingAmount}>
                <MoneyInput
                  id="fund-funding-amount"
                  value={v.fundingAmount as number | undefined}
                  onChange={(n) => set("fundingAmount", n ?? null)}
                />
              </Field>
              <Field label="Fecha" htmlFor="fund-funding-date" error={form.errors.openingDate}>
                <Input
                  id="fund-funding-date"
                  type="date"
                  value={v.openingDate ?? ""}
                  onChange={(e) => set("openingDate", e.target.value)}
                />
              </Field>
            </div>
          </>
        )}
      </fieldset>

      <Field label="Notas (opcional)" htmlFor="fund-notes">
        <Textarea id="fund-notes" rows={2} value={v.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />
      </Field>
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Crear fondo
      </Button>
    </form>
  );
}

function EditFundForm({
  institutions,
  initial,
  onDone,
}: {
  institutions: InstitutionChoice[];
  initial: FundFormValues;
  onDone: () => void;
}) {
  const form = useFormAction(updateFundInput, updateFundAction, {
    initial,
    successMessage: "Fondo actualizado",
    onSuccess: onDone,
  });
  const set = form.set as (key: string, value: unknown) => void;
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <CommonFields values={form.values} set={set} errors={form.errors} institutions={institutions} />
      <Field label="Notas (opcional)" htmlFor="fund-notes">
        <Textarea
          id="fund-notes"
          rows={2}
          value={form.values.notes ?? ""}
          onChange={(e) => set("notes", e.target.value)}
        />
      </Field>
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Guardar cambios
      </Button>
    </form>
  );
}
