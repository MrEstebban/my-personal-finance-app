import type { Metadata } from "next";
import { Landmark, Plus } from "lucide-react";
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
import {
  ACCOUNT_TYPE_LABELS,
  BASIC_ACCOUNT_TYPES,
} from "@/modules/transactions/domain/ledger";

export const metadata: Metadata = { title: "Cuentas" };

export default async function AccountsPage() {
  const user = await requireUser();
  const [accounts, institutions] = await Promise.all([
    listAccounts(user.id, {
      types: [...BASIC_ACCOUNT_TYPES],
      includeArchived: true,
    }),
    listInstitutions(user.id),
  ]);
  const active = accounts.filter((a) => !a.archived);
  const archived = accounts.filter((a) => a.archived);
  const totalCop = active
    .filter((a) => a.currency === "COP")
    .reduce((sum, a) => sum + a.balance, 0);
  const institutionChoices = institutions.map((i) => ({
    id: i.id,
    name: i.name,
    color: i.color,
  }));

  // Agrupa por entidad para ver de un vistazo cuánto hay en cada banco.
  const groups = new Map<
    string,
    { name: string; color: string | null; accounts: AccountSummary[] }
  >();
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
            Saldo disponible en cuentas, billeteras y efectivo:{" "}
            <Amount value={totalCop} className="font-semibold" />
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
            const subtotal = group.accounts
              .filter((a) => a.currency === "COP")
              .reduce((s, a) => s + a.balance, 0);
            return (
              <Card key={group.name}>
                <CardHeader className="flex-row items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <span
                      className="size-3 rounded-full"
                      style={{ backgroundColor: group.color ?? "#a29aa8" }}
                    />
                    {group.name}
                  </CardTitle>
                  <Amount
                    value={subtotal}
                    className="text-muted-foreground text-sm"
                  />
                </CardHeader>
                <CardContent className="divide-y">
                  {group.accounts.map((account) => (
                    <div
                      key={account.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{account.name}</p>
                        <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
                          {ACCOUNT_TYPE_LABELS[account.type]}
                          {account.id === user.defaultAccountId ? (
                            <Badge variant="secondary">Predeterminada</Badge>
                          ) : null}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Amount
                          value={account.balance}
                          currency={account.currency}
                          className="font-semibold"
                        />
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

      {archived.length ? (
        <section className="mt-8">
          <h2 className="text-muted-foreground mb-3 text-sm font-medium">
            Archivadas
          </h2>
          <Card>
            <CardContent className="divide-y">
              {archived.map((account) => (
                <div
                  key={account.id}
                  className="flex items-center justify-between gap-3 py-3 opacity-70"
                >
                  <p className="truncate">
                    {account.name}
                    <span className="text-muted-foreground">
                      {" "}
                      · {account.institution?.name ?? "Sin entidad"}
                    </span>
                  </p>
                  <div className="flex items-center gap-2">
                    <Amount
                      value={account.balance}
                      currency={account.currency}
                    />
                    <AccountActions
                      account={account}
                      institutions={institutionChoices}
                      isDefault={false}
                    />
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
