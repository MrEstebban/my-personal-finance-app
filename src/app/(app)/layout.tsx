import { AppSidebar } from "@/components/layout/app-sidebar";
import { MobileNav } from "@/components/layout/mobile-nav";
import { requireUser } from "@/modules/auth/session";
import { listAccountOptions } from "@/modules/accounts/queries";
import { listCardOptions } from "@/modules/cards/queries";
import { listCategoryOptions } from "@/modules/categories/service";
import { QuickAdd } from "@/modules/transactions/components/quick-add";

/**
 * Layout de toda la zona privada. `requireUser()` valida la sesión contra la
 * BD en cada request (el proxy solo revisa que exista la cookie).
 */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const [accounts, cards, categories] = await Promise.all([
    listAccountOptions(user.id, { includeLoans: true }),
    listCardOptions(user.id),
    listCategoryOptions(user.id),
  ]);

  return (
    <div className="flex min-h-dvh">
      <a
        href="#contenido"
        className="sr-only z-50 rounded-lg bg-primary text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:px-4 focus:py-2"
      >
        Saltar al contenido
      </a>
      <AppSidebar displayName={user.displayName} />
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sin backdrop-filter: haría del header el contenedor de los elementos `fixed`
            (el botón flotante "+" del celular quedaría fuera de la pantalla). */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b bg-background px-4 py-3 lg:px-8">
          <p className="font-semibold lg:hidden">Mis Finanzas</p>
          <div className="ml-auto">
            <QuickAdd
              accounts={accounts}
              cards={cards}
              categories={categories}
              defaultAccountId={user.defaultAccountId}
            />
          </div>
        </header>
        <main
          id="contenido"
          tabIndex={-1}
          className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-28 outline-none lg:px-8 lg:pb-10"
        >
          {children}
        </main>
      </div>
      <MobileNav />
    </div>
  );
}
