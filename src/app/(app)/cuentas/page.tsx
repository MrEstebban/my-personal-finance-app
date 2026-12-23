import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, CreditCard, HandCoins, Landmark, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Amount } from "@/components/amount";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { requireUser } from "@/modules/auth/session";
import { listAccounts, type AccountSummary } from "@/modules/accounts/queries";
import { AccountActions } from "@/modules/accounts/components/account-actions";
import { AccountFormDialog } from "@/modules/accounts/components/account-form-dialog";
import { listInstitutions } from "@/modules/institutions/service";
import { listCards } from "@/modules/cards/queries";
import { listLoans, type LoanSummary } from "@/modules/loans/queries";
import { ACCOUNT_TYPE_LABELS, BASIC_ACCOUNT_TYPES } from "@/modules/transactions/domain/ledger";

export const metadata: Metadata = { title: "Cuentas" };

export default async function AccountsPage() {
  const user = await requireUser();
  const [accounts, institutions, cards, loans] = await Promise.all([
    listAccounts(user.id, {
      types: [...BASIC_ACCOUNT_TYPES],
      includeArchived: true,
    }),
    listInstitutions(user.id),
    listCards(user.id),
    listLoans(user.id),
  ]);
  // Los préstamos (D-31): lo que debo va con las deudas y lo que me deben aparte; ninguno suma al disponible.
  const owing = loans.filter((l) => l.direction === "PAYABLE" && l.owed > 0);
  const lent = loans.filter((l) => l.direction === "RECEIVABLE" && l.owed > 0);
  const loansDebt = owing.reduce((sum, l) => sum + l.owed, 0);
  const lentTotal = lent.reduce((sum, l) => sum + l.owed, 0);
  // Las tarjetas de crédito son deudas: se muestran aparte y no se suman al disponible.
  const creditCards = cards.filter((c) => c.credit);
  const cardsDebt = creditCards.reduce((sum, c) => sum + c.credit!.debt, 0);
  const active = accounts.filter((a) => !a.archived);
  const archived = accounts.filter((a) => a.archived);
  const totalCop = active.filter((a) => a.currency === "COP").reduce((sum, a) => sum + a.balance, 0);
  const institutionChoices = institutions.map((i) => ({
    id: i.id,
    name: i.name,
    color: i.color,
  }));

  // Agrupa por entidad para ver de un vistazo cuánto hay en cada banco.
  const groups = new Map<string, { name: string; color: string | null; accounts: AccountSummary[] }>();
  for (const account of active) {
    const key = account.institution?.id ?? "none";
    const group = groups.get(key) ?? {
      name: account.institution?.name ?? "Sin entidad",
      color: account.institution?.color ?? null,
      accounts: [],
    };
    group.accounts.push(account);
    groups.set(key, group);
  }

  const newButton = (
    <AccountFormDialog
      institutions={institutionChoices}
      trigger={
        <Button>
          <Plus /> Nueva cuenta
        </Button>
      }
    />
  );

  return (
    <>
      <PageHeader
        title="Cuentas"
        description={
          <>
            Saldo disponible en cuentas, billeteras y efectivo: <Amount value={totalCop} className="font-semibold" />
            {creditCards.length ? (
              <>
                {" "}
                · Debes <Amount value={cardsDebt} className="font-semibold" /> en tarjetas de crédito
              </>
            ) : null}
            {owing.length ? (
              <>
                {" "}
                · Debes <Amount value={loansDebt} className="font-semibold" /> en préstamos
              </>
            ) : null}
            {lent.length ? (
              <>
                {" "}
                · Te deben <Amount value={lentTotal} className="font-semibold" />
              </>
            ) : null}
          </>
        }
        actions={newButton}
      />

      {active.length === 0 ? (
        <Card>
          <EmptyState
            icon={Landmark}
            title="Aún no tienes cuentas"
            description="Crea tus cuentas de Bancolombia, Nu, Nequi, Daviplata o efectivo para empezar a registrar movimientos."
            action={newButton}
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[...groups.values()].map((group) => {
            const subtotal = group.accounts.filter((a) => a.currency === "COP").reduce((s, a) => s + a.balance, 0);
            return (
              <Card key={group.name}>
                <CardHeader className="flex-row items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <span className="size-3 rounded-full" style={{ backgroundColor: group.color ?? "#a29aa8" }} />
                    {group.name}
                  </CardTitle>
                  <Amount value={subtotal} className="text-sm text-muted-foreground" />
                </CardHeader>
                <CardContent className="divide-y">
                  {group.accounts.map((account) => (
                    <div key={account.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{account.name}</p>
                        <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          {ACCOUNT_TYPE_LABELS[account.type]}
                          {account.id === user.defaultAccountId ? (
                            <Badge variant="secondary">Predeterminada</Badge>
                          ) : null}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Amount value={account.balance} currency={account.currency} className="font-semibold" />
                        <AccountActions
                          account={account}
                          institutions={institutionChoices}
                          isDefault={account.id === user.defaultAccountId}
                        />
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {creditCards.length ? (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-medium text-muted-foreground">Tarjetas de crédito (deudas)</h2>
          <Card>
            <CardContent className="divide-y">
              {creditCards.map((card) => (
                <Link
                  key={card.id}
                  href={`/tarjetas/${card.id}`}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 hover:text-primary"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
                      <CreditCard className="size-4" aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{card.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {[card.institution?.name, card.last4 ? `•••• ${card.last4}` : null]
                          .filter(Boolean)
                          .join(" · ") || "Tarjeta de crédito"}
                      </span>
                    </span>
                  </span>
                  <span className="flex items-center gap-2 text-right">
                    <span>
                      <span className="block text-xs text-muted-foreground">
                        {card.credit!.creditInFavor > 0 ? "Saldo a favor" : "Debes"}
                      </span>
                      <Amount
                        value={card.credit!.creditInFavor > 0 ? card.credit!.creditInFavor : card.credit!.debt}
                        className="font-semibold"
                      />
                    </span>
                    <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                  </span>
                </Link>
              ))}
            </CardContent>
          </Card>
        </section>
      ) : null}

      {owing.length ? <LoansSection title="Préstamos que debo (deudas)" loans={owing} /> : null}
      {lent.length ? <LoansSection title="Préstamos que me deben" loans={lent} /> : null}

      {archived.length ? (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-medium text-muted-foreground">Archivadas</h2>
          <Card>
            <CardContent className="divide-y">
              {archived.map((account) => (
                <div key={account.id} className="flex items-center justify-between gap-3 py-3 opacity-70">
                  <p className="truncate">
                    {account.name}
                    <span className="text-muted-foreground"> · {account.institution?.name ?? "Sin entidad"}</span>
                  </p>
                  <div className="flex items-center gap-2">
                    <Amount value={account.balance} currency={account.currency} />
                    <AccountActions account={account} institutions={institutionChoices} isDefault={false} />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </section>
      ) : null}
    </>
  );
}

/** Préstamos con saldo (lo que debo o lo que me deben), enlazados a su pantalla. */
function LoansSection({ title, loans }: { title: string; loans: LoanSummary[] }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-sm font-medium text-muted-foreground">{title}</h2>
      <Card>
        <CardContent className="divide-y">
          {loans.map((loan) => (
            <Link
              key={loan.id}
              href={`/prestamos/${loan.id}`}
              className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 hover:text-primary"
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
                  <HandCoins className="size-4" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{loan.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{loan.counterparty}</span>
                </span>
              </span>
              <span className="flex items-center gap-2 text-right">
                <span>
                  <span className="block text-xs text-muted-foreground">
                    {loan.direction === "PAYABLE" ? "Debes" : "Te debe"}
                  </span>
                  <Amount value={loan.owed} className="font-semibold" />
                </span>
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
              </span>
            </Link>
          ))}
        </CardContent>
      </Card>
    </section>
  );
}
