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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Amount } from "@/components/amount";
import { Field } from "@/components/forms/field";
import { MoneyInput } from "@/components/forms/money-input";
import { DecimalInput } from "@/components/forms/decimal-input";
import {
  AccountSelect,
  type AccountChoice,
} from "@/components/forms/entity-selects";
import {
  InstitutionSelect,
  type InstitutionChoice,
} from "@/components/forms/institution-select";
import type { InterestPayment } from "@/generated/prisma/enums";
import { useFormAction } from "@/hooks/use-form-action";
import { formatDateLong, todayIso, type IsoDate } from "@/lib/dates";
import { formatPct } from "@/lib/money";
import { createCdtAction, renewCdtAction, updateCdtAction } from "../actions";
import {
  cdtProjection,
  defaultCdtName,
  DEFAULT_WITHHOLDING_PCT,
  INTEREST_PAYMENT_LABELS,
  maturityDate,
} from "../domain/cdt";
import { createCdtInput, renewCdtInput, updateCdtInput } from "../schemas";

export type CdtFormValues = {
  id: string;
  name: string;
  institutionId: string;
  principal: number;
  startDate: IsoDate;
  termDays: number;
  rateEa: number;
  interestPayment: InterestPayment;
  withholdingPct: number;
  certificateNumber: string | null;
  autoRenew: boolean;
  notes: string | null;
};

const TERM_PRESETS = [90, 180, 360, 540];
const INTEREST_PAYMENTS = Object.keys(
  INTEREST_PAYMENT_LABELS,
) as InterestPayment[];
const FUNDING_TYPES = new Set(["BANK", "WALLET", "CASH", "POCKET"]);

/** Cuentas en pesos desde/hacia las que se mueve el dinero de un CDT. */
export function cdtMoneyAccounts(accounts: AccountChoice[]) {
  return accounts.filter(
    (a) => a.currency === "COP" && FUNDING_TYPES.has(a.type),
  );
}

/** Crear o editar un CDT, con vista previa en vivo del vencimiento y los intereses. */
export function CdtFormDialog({
  trigger,
  institutions,
  accounts,
  initial,
}: {
  trigger: ReactNode;
  institutions: InstitutionChoice[];
  /** Cuentas desde donde se puede fondear (solo al crear). */
  accounts?: AccountChoice[];
  initial?: CdtFormValues;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{initial ? "Editar CDT" : "Nuevo CDT"}</DialogTitle>
          <DialogDescription>
            Copia los datos del certificado: monto, fecha de apertura, plazo en
            días y tasa efectiva anual.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          initial ? (
            <EditCdtForm
              institutions={institutions}
              initial={initial}
              onDone={() => setOpen(false)}
            />
          ) : (
            <CreateCdtForm
              institutions={institutions}
              accounts={accounts ?? []}
              onDone={() => setOpen(false)}
            />
          )
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

type Values = {
  name?: string | null;
  institutionId?: string | null;
  principal?: unknown;
  startDate?: string;
  termDays?: unknown;
  rateEa?: unknown;
  interestPayment?: InterestPayment;
  withholdingPct?: unknown;
  certificateNumber?: string | null;
  autoRenew?: boolean;
  notes?: string | null;
};
type SetValue = (key: string, value: unknown) => void;

function TermsFields({
  values: v,
  set,
  errors,
  institutions,
}: {
  values: Values;
  set: SetValue;
  errors: Record<string, string>;
  institutions: InstitutionChoice[];
}) {
  const term = Number(v.termDays);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Banco o entidad"
          htmlFor="cdt-institution"
          error={errors.institutionId}
        >
          <InstitutionSelect
            id="cdt-institution"
            institutions={institutions}
            allowNone={false}
            invalid={Boolean(errors.institutionId)}
            value={v.institutionId}
            onChange={(id) => set("institutionId", id)}
          />
        </Field>
        <Field
          label="Monto invertido"
          htmlFor="cdt-principal"
          error={errors.principal}
        >
          <MoneyInput
            id="cdt-principal"
            value={v.principal as number | undefined}
            onChange={(n) => set("principal", n)}
          />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Fecha de apertura"
          htmlFor="cdt-start"
          error={errors.startDate}
        >
          <Input
            id="cdt-start"
            type="date"
            value={v.startDate ?? ""}
            onChange={(e) => set("startDate", e.target.value)}
          />
        </Field>
        <Field label="Plazo en días" htmlFor="cdt-term" error={errors.termDays}>
          <Input
            id="cdt-term"
            inputMode="numeric"
            autoComplete="off"
            className="tabular"
            value={
              v.termDays === undefined || v.termDays === null
                ? ""
                : String(v.termDays)
            }
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
              set("termDays", digits ? Number(digits) : undefined);
            }}
          />
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            className="w-full"
            aria-label="Plazos comunes"
            value={TERM_PRESETS.includes(term) ? String(term) : ""}
            onValueChange={(d) => d && set("termDays", Number(d))}
          >
            {TERM_PRESETS.map((d) => (
              <ToggleGroupItem
                key={d}
                value={String(d)}
                className="flex-1 text-xs"
              >
                {d} d
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tasa E.A." htmlFor="cdt-rate" error={errors.rateEa}>
          <DecimalInput
            id="cdt-rate"
            suffix="% E.A."
            placeholder="0,00"
            value={v.rateEa as number | undefined}
            // Vacío = sin tasa (error), no 0 %.
            onChange={(n) => set("rateEa", n ?? undefined)}
          />
        </Field>
        <Field label="Pago de intereses" htmlFor="cdt-payment">
          <Select
            value={v.interestPayment ?? "AT_MATURITY"}
            onValueChange={(p) => set("interestPayment", p)}
          >
            <SelectTrigger id="cdt-payment" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {INTEREST_PAYMENTS.map((p) => (
                <SelectItem key={p} value={p}>
                  {INTEREST_PAYMENT_LABELS[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
    </>
  );
}

function DetailFields({
  values: v,
  set,
  errors,
  institutions,
}: {
  values: Values;
  set: SetValue;
  errors: Record<string, string>;
  institutions: InstitutionChoice[];
}) {
  const institution =
    institutions.find((i) => i.id === v.institutionId)?.name ?? null;
  const term = Number(v.termDays);
  const hasErrors = Boolean(
    errors.name || errors.certificateNumber || errors.withholdingPct,
  );
  return (
    // Se abre solo si hay errores aquí, para que no queden ocultos.
    <details className="rounded-lg border" open={hasErrors || undefined}>
      <summary className="hover:bg-muted cursor-pointer rounded-lg px-3 py-2 text-sm font-medium">
        Más detalles{" "}
        <span className="text-muted-foreground font-normal">
          (nombre, certificado, retención…)
        </span>
      </summary>
      <div className="grid gap-4 border-t p-3">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Nombre (opcional)"
            htmlFor="cdt-name"
            error={errors.name}
          >
            <Input
              id="cdt-name"
              placeholder={defaultCdtName(
                institution,
                Number.isInteger(term) && term > 0 ? term : 180,
              )}
              value={v.name ?? ""}
              onChange={(e) => set("name", e.target.value)}
            />
          </Field>
          <Field
            label="N.º de certificado (opcional)"
            htmlFor="cdt-certificate"
            error={errors.certificateNumber}
          >
            <Input
              id="cdt-certificate"
              value={v.certificateNumber ?? ""}
              onChange={(e) => set("certificateNumber", e.target.value)}
            />
          </Field>
        </div>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <Field
            label="Retención en la fuente"
            htmlFor="cdt-withholding"
            error={errors.withholdingPct}
            hint={`Lo usual es ${DEFAULT_WITHHOLDING_PCT} % sobre los intereses.`}
          >
            <DecimalInput
              id="cdt-withholding"
              suffix="%"
              maxDecimals={2}
              value={v.withholdingPct as number | undefined}
              onChange={(n) => set("withholdingPct", n ?? 0)}
            />
          </Field>
          <div className="flex items-center gap-3 sm:pt-7">
            <Switch
              id="cdt-renew"
              checked={v.autoRenew ?? false}
              onCheckedChange={(c) => set("autoRenew", c)}
            />
            <Label htmlFor="cdt-renew">Renovación automática</Label>
          </div>
        </div>
        <Field label="Notas (opcional)" htmlFor="cdt-notes">
          <Textarea
            id="cdt-notes"
            rows={2}
            value={v.notes ?? ""}
            onChange={(e) => set("notes", e.target.value)}
          />
        </Field>
      </div>
    </details>
  );
}

const previewInput = createCdtInput.pick({
  principal: true,
  startDate: true,
  termDays: true,
  rateEa: true,
  interestPayment: true,
  withholdingPct: true,
});

/** Proyección al vencimiento calculada en el navegador con el mismo dominio que usa el servidor. */
export function CdtPreview({ values }: { values: Values }) {
  const parsed = previewInput.safeParse(values);
  if (!parsed.success) {
    return (
      <div
        aria-live="polite"
        className="text-muted-foreground rounded-lg border border-dashed p-3 text-sm"
      >
        Completa el monto, la fecha, el plazo y la tasa para ver cuánto vas a
        recibir.
      </div>
    );
  }
  const terms = parsed.data;
  const p = cdtProjection(terms);
  const maturity = maturityDate(terms.startDate, terms.termDays);
  const matured = maturity <= todayIso();

  return (
    <div
      aria-live="polite"
      className="bg-accent/40 grid gap-3 rounded-lg border p-3 text-sm"
    >
      <p>
        {matured ? "Venció el" : "Vence el"}{" "}
        <strong>{formatDateLong(maturity)}</strong>
        {matured ? (
          <span className="text-muted-foreground">
            {" "}
            — quedará pendiente por liquidar
          </span>
        ) : null}
      </p>
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
        <dt className="text-muted-foreground">Intereses brutos</dt>
        <dd className="text-right">
          <Amount value={p.gross} />
        </dd>
        <dt className="text-muted-foreground">
          Retención ({formatPct(terms.withholdingPct, 0)})
        </dt>
        <dd className="text-right">
          <Amount value={-p.withholding} signed />
        </dd>
        <dt className="text-muted-foreground">Intereses netos</dt>
        <dd className="text-right">
          <Amount value={p.net} signed />
        </dd>
        <dt className="border-t pt-1 font-medium">Total al vencimiento</dt>
        <dd className="border-t pt-1 text-right font-semibold">
          <Amount value={p.total} />
        </dd>
      </dl>
      {p.periodic ? (
        <p className="text-muted-foreground text-xs">
          {p.periodic.periods} {p.periodic.periods === 1 ? "pago" : "pagos"} de{" "}
          <Amount value={p.periodic.netPerPeriod} /> netos cada{" "}
          {p.periodic.periodDays} días. Los intereses no se reinvierten, por eso
          el total es algo menor que con pago al vencimiento.
        </p>
      ) : null}
      <p className="text-muted-foreground text-xs">
        Estimado sobre 365 días; el valor exacto lo confirma el banco al
        liquidar.
      </p>
    </div>
  );
}

function SubmitButton({
  pending,
  children,
}: {
  pending: boolean;
  children: ReactNode;
}) {
  return (
    <Button type="submit" disabled={pending}>
      {pending ? <Loader2 className="animate-spin" /> : null}
      {children}
    </Button>
  );
}

function CreateCdtForm({
  institutions,
  accounts,
  onDone,
}: {
  institutions: InstitutionChoice[];
  accounts: AccountChoice[];
  onDone: () => void;
}) {
  const funding = cdtMoneyAccounts(accounts);
  const [mode, setMode] = useState<"existing" | "transfer">("existing");
  const form = useFormAction(createCdtInput, createCdtAction, {
    initial: {
      startDate: todayIso(),
      termDays: 180,
      interestPayment: "AT_MATURITY",
      withholdingPct: DEFAULT_WITHHOLDING_PCT,
      autoRenew: false,
      fundingAccountId: null,
    },
    successMessage: "CDT creado",
    onSuccess: onDone,
  });
  const v = form.values;
  const set = form.set as SetValue;

  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <TermsFields
        values={v}
        set={set}
        errors={form.errors}
        institutions={institutions}
      />
      <CdtPreview values={v} />

      <div className="grid gap-3 rounded-lg border p-3">
        <p className="text-sm font-medium">¿De dónde sale el dinero?</p>
        <ToggleGroup
          type="single"
          variant="outline"
          className="w-full"
          value={mode}
          onValueChange={(m) => {
            if (!m) return;
            setMode(m as typeof mode);
            set(
              "fundingAccountId",
              m === "transfer" ? (funding[0]?.id ?? null) : null,
            );
          }}
        >
          <ToggleGroupItem value="existing" className="flex-1">
            Ya tengo el CDT
          </ToggleGroupItem>
          <ToggleGroupItem
            value="transfer"
            className="flex-1"
            disabled={!funding.length}
          >
            Sale de una cuenta
          </ToggleGroupItem>
        </ToggleGroup>
        {mode === "transfer" ? (
          <Field
            label="Cuenta de origen"
            htmlFor="cdt-funding"
            error={form.errors.fundingAccountId}
            hint="Se registra un traslado por el monto invertido en la fecha de apertura."
          >
            <AccountSelect
              id="cdt-funding"
              accounts={funding}
              value={v.fundingAccountId}
              onChange={(id) => set("fundingAccountId", id)}
            />
          </Field>
        ) : (
          <p className="text-muted-foreground text-xs">
            Solo se registra el CDT con su saldo; no se descuenta de ninguna
            cuenta.
          </p>
        )}
      </div>

      <DetailFields
        values={v}
        set={set}
        errors={form.errors}
        institutions={institutions}
      />
      <SubmitButton pending={form.pending}>Crear CDT</SubmitButton>
    </form>
  );
}

function EditCdtForm({
  institutions,
  initial,
  onDone,
}: {
  institutions: InstitutionChoice[];
  initial: CdtFormValues;
  onDone: () => void;
}) {
  // Si el nombre es el automático, se deja vacío para que se regenere al cambiar plazo o entidad.
  const institution =
    institutions.find((i) => i.id === initial.institutionId)?.name ?? null;
  const autoName =
    initial.name === defaultCdtName(institution, initial.termDays);
  const form = useFormAction(updateCdtInput, updateCdtAction, {
    initial: { ...initial, name: autoName ? "" : initial.name },
    successMessage: "CDT actualizado",
    onSuccess: onDone,
  });
  const v = form.values;
  const set = form.set as SetValue;

  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <TermsFields
        values={v}
        set={set}
        errors={form.errors}
        institutions={institutions}
      />
      <p className="text-muted-foreground -mt-2 text-xs">
        Si cambias el monto o la fecha, también se ajusta el traslado de
        apertura (si lo hubo).
      </p>
      <CdtPreview values={v} />
      <DetailFields
        values={v}
        set={set}
        errors={form.errors}
        institutions={institutions}
      />
      <SubmitButton pending={form.pending}>Guardar cambios</SubmitButton>
    </form>
  );
}

export type RenewCdtDefaults = {
  previousCdtId: string;
  institutionId: string;
  principal: number;
  startDate: IsoDate;
  termDays: number;
  rateEa: number;
  interestPayment: InterestPayment;
  withholdingPct: number;
  autoRenew: boolean;
  fundingAccountId: string | null;
};

/**
 * Nuevo CDT que reemplaza a uno liquidado: el dinero sale de la cuenta donde
 * llegó la liquidación y ambos quedan enlazados ("Renovado en …").
 */
export function RenewCdtForm({
  institutions,
  accounts,
  defaults,
  onDone,
}: {
  institutions: InstitutionChoice[];
  accounts: AccountChoice[];
  defaults: RenewCdtDefaults;
  onDone: () => void;
}) {
  const funding = cdtMoneyAccounts(accounts);
  const form = useFormAction(renewCdtInput, renewCdtAction, {
    initial: {
      ...defaults,
      fundingAccountId: defaults.fundingAccountId ?? funding[0]?.id ?? "",
    },
    successMessage: "CDT renovado",
    onSuccess: onDone,
  });
  const v = form.values;
  const set = form.set as SetValue;

  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <TermsFields
        values={v}
        set={set}
        errors={form.errors}
        institutions={institutions}
      />
      <p className="text-muted-foreground -mt-2 text-xs">
        Confirma con el banco la tasa de la renovación: suele cambiar.
      </p>
      <CdtPreview values={v} />
      <Field
        label="El dinero sale de"
        htmlFor="cdt-renew-funding"
        error={form.errors.fundingAccountId}
        hint="Normalmente la cuenta donde llegó la liquidación."
      >
        <AccountSelect
          id="cdt-renew-funding"
          accounts={funding}
          value={v.fundingAccountId}
          onChange={(id) => set("fundingAccountId", id)}
        />
      </Field>
      <DetailFields
        values={v}
        set={set}
        errors={form.errors}
        institutions={institutions}
      />
      <SubmitButton pending={form.pending}>Renovar CDT</SubmitButton>
    </form>
  );
}
