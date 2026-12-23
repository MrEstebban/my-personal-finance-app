import type { Metadata } from "next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TabsContent } from "@/components/ui/tabs";
import { PageHeader } from "@/components/layout/page-header";
import { requireUser } from "@/modules/auth/session";
import { getSecurityOverview } from "@/modules/auth/queries";
import { ChangePasswordForm } from "@/modules/auth/components/change-password-form";
import { LoginAttempts, SessionsList } from "@/modules/auth/components/sessions-list";
import { TwoFactorSettings } from "@/modules/auth/components/two-factor-settings";
import { listAccountOptions } from "@/modules/accounts/queries";
import { DefaultAccountForm } from "@/modules/accounts/components/default-account-form";
import { listCategories } from "@/modules/categories/service";
import { CategoriesManager } from "@/modules/categories/components/categories-manager";
import { listInstitutions } from "@/modules/institutions/service";
import { InstitutionsManager } from "@/modules/institutions/components/institutions-manager";
import { listRecurringRules } from "@/modules/recurring/queries";
import {
  getTelegramBotUsername,
  isTelegramBotConfigured,
  isTelegramWebhookSecretConfigured,
  listTelegramLinks,
} from "@/modules/telegram/queries";
import { TelegramSettingsCard } from "@/modules/telegram/components/telegram-settings-card";
import { RecurringRulesCard } from "@/modules/recurring/components/recurring-rules-card";
import { BASIC_ACCOUNT_TYPES } from "@/modules/transactions/domain/ledger";
import { getCardReminderDays } from "@/modules/cards/queries";
import { CardReminderForm } from "@/modules/cards/components/card-reminder-form";
import { getLoanReminderDays } from "@/modules/loans/queries";
import { LoanReminderForm } from "@/modules/loans/components/loan-reminder-form";
import { SettingsTabs } from "./settings-tabs";

export const metadata: Metadata = { title: "Configuración" };

const TABS = [
  { value: "seguridad", label: "Seguridad" },
  { value: "entidades", label: "Entidades" },
  { value: "categorias", label: "Categorías" },
  { value: "recurrentes", label: "Recurrentes" },
  { value: "telegram", label: "Telegram" },
  { value: "preferencias", label: "Preferencias" },
];

export default async function SettingsPage({ searchParams }: PageProps<"/configuracion">) {
  const user = await requireUser();
  const { tab } = await searchParams;
  const initial = TABS.some((t) => t.value === tab) ? (tab as string) : "seguridad";

  const [
    security,
    institutions,
    categories,
    accounts,
    recurring,
    telegramLinks,
    botUsername,
    cardReminderDays,
    loanReminderDays,
  ] = await Promise.all([
    getSecurityOverview(user.id, user.username),
    listInstitutions(user.id),
    listCategories(user.id, { includeArchived: true }),
    listAccountOptions(user.id),
    listRecurringRules(user.id),
    listTelegramLinks(user.id),
    getTelegramBotUsername(),
    getCardReminderDays(user.id),
    getLoanReminderDays(user.id),
  ]);
  // Los recurrentes caen en bancos, billeteras, efectivo, cajitas o tarjetas de crédito (estas, solo gastos;
  // activas: listAccountOptions ya excluye archivadas).
  const recurringAccounts = accounts.filter(
    (a) =>
      (BASIC_ACCOUNT_TYPES as readonly string[]).includes(a.type) || a.type === "POCKET" || a.type === "CREDIT_CARD",
  );
  const activeCategories = categories.filter((c) => !c.archived);
  const basicAccounts = accounts.filter((a) => (BASIC_ACCOUNT_TYPES as readonly string[]).includes(a.type));

  return (
    <>
      <PageHeader title="Configuración" description="Seguridad de tu cuenta, entidades, categorías y preferencias." />

      <SettingsTabs tabs={TABS} initial={initial}>
        <TabsContent value="seguridad" className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Verificación en dos pasos</CardTitle>
              <CardDescription>
                Además de la contraseña, pide un código de Google Authenticator (o Authy, 1Password…) al iniciar sesión.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TwoFactorSettings enabled={user.totpEnabled} recoveryCodesLeft={security.recoveryCodesLeft} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Cambiar contraseña</CardTitle>
              <CardDescription>Al cambiarla se cierran tus otras sesiones abiertas.</CardDescription>
            </CardHeader>
            <CardContent>
              <ChangePasswordForm />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Sesiones activas</CardTitle>
              <CardDescription>
                Dispositivos donde tienes la sesión abierta. Cierra los que no reconozcas.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <SessionsList sessions={security.sessions} currentSessionId={user.sessionId} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Intentos de inicio de sesión</CardTitle>
              <CardDescription>
                Los 10 más recientes con tu usuario. Si ves fallos que no hiciste tú, cambia la contraseña.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <LoginAttempts attempts={security.attempts} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="entidades">
          <Card>
            <CardHeader>
              <CardTitle>Entidades</CardTitle>
              <CardDescription>
                Bancos, billeteras y brokers donde tienes cuentas. Agrupan tus cuentas y sirven como filtro en
                Movimientos.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <InstitutionsManager
                institutions={institutions.map((i) => ({
                  id: i.id,
                  name: i.name,
                  color: i.color,
                  accountCount: i._count.accounts,
                }))}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="categorias">
          <Card>
            <CardHeader>
              <CardTitle>Categorías</CardTitle>
              <CardDescription>
                Clasifican tus ingresos y gastos. Las palabras clave ayudan al bot de Telegram a adivinar la categoría.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <CategoriesManager categories={categories} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="recurrentes">
          <Card>
            <CardHeader>
              <CardTitle>Recurrentes</CardTitle>
              <CardDescription>
                Ingresos y gastos que se repiten (salario, arriendo, suscripciones). Cada día la app crea los
                movimientos cuya fecha ya llegó; con “Poner al día” lo haces ahora.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <RecurringRulesCard
                rules={recurring}
                accounts={recurringAccounts}
                categories={activeCategories}
                defaultAccountId={user.defaultAccountId}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="telegram">
          <Card>
            <CardHeader>
              <CardTitle>Telegram</CardTitle>
              <CardDescription>
                Registra ingresos y gastos enviándole un mensaje a tu bot. Solo los chats vinculados pueden usarlo.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TelegramSettingsCard
                configured={isTelegramBotConfigured()}
                webhookSecretConfigured={isTelegramWebhookSecretConfigured()}
                botUsername={botUsername}
                links={telegramLinks}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="preferencias" className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Cuenta predeterminada</CardTitle>
              <CardDescription>
                La que viene elegida al registrar un movimiento (en la web y en el bot de Telegram).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DefaultAccountForm accounts={basicAccounts} currentId={user.defaultAccountId} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Recordatorios de tarjetas</CardTitle>
              <CardDescription>
                Te aviso por Telegram antes de la fecha límite de pago de tus tarjetas de crédito, si aún falta cubrir
                el mínimo.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <CardReminderForm currentDays={cardReminderDays} hasTelegram={telegramLinks.length > 0} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Recordatorios de préstamos</CardTitle>
              <CardDescription>
                Te aviso por Telegram antes de cada cuota o fecha acordada de los préstamos: lo que te deben (para
                cobrar) y lo que debes (para pagar), y si se atrasan.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <LoanReminderForm currentDays={loanReminderDays} hasTelegram={telegramLinks.length > 0} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Tu usuario</CardTitle>
              <CardDescription>Se definen al crear el usuario con el script `user:create`.</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <dt className="text-muted-foreground">Usuario</dt>
                <dd className="font-medium">{user.username}</dd>
                <dt className="text-muted-foreground">Nombre</dt>
                <dd className="font-medium">{user.displayName}</dd>
              </dl>
            </CardContent>
          </Card>
        </TabsContent>
      </SettingsTabs>
    </>
  );
}
