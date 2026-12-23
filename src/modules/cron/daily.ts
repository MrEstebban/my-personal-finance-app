import "server-only";
import { todayIso, type IsoDate } from "@/lib/dates";
import { cleanupAuthData } from "@/modules/auth/cleanup";
import { closeDueStatements } from "@/modules/cards/statements";
import { accrueDueLoanInterest } from "@/modules/loans/service";
import { runDueRecurring } from "@/modules/recurring/service";
import {
  cleanupTelegramData,
  sendCardReminders,
  sendCdtReminders,
  sendLoanReminders,
} from "@/modules/telegram/notifications";

type StepResult<T> = { ok: true; data: T } | { ok: false; error: string };

/** Corre una tarea aislada: si falla, se registra y las demás siguen. */
async function step<T>(name: string, run: () => Promise<T>): Promise<StepResult<T>> {
  try {
    return { ok: true, data: await run() };
  } catch (error) {
    console.error(`[cron] falló "${name}"`, error);
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Tareas del cron diario (6:00 a. m. Bogotá), en este orden:
 * 1. Movimientos recurrentes vencidos (idempotente: repetir no duplica).
 * 2. Extractos de tarjetas cuyo corte ya pasó (idempotente; después de los recurrentes, para que una suscripción
 *    cargada a la tarjeta entre en su extracto).
 * 3. Intereses de los préstamos de los periodos ya cerrados (idempotente; recupera los días en que no corrió).
 * 4. Recordatorios por Telegram (si hay bot configurado): CDTs, pagos de tarjetas y cobros y pagos de préstamos.
 * 5. Limpieza: códigos de vinculación y borradores vencidos, sesiones vencidas
 *    e intentos de inicio de sesión de más de 90 días.
 */
export async function runDailyJobs(today: IsoDate = todayIso()) {
  const recurring = await step("recurrentes", () => runDueRecurring({ today }));
  if (recurring.ok) {
    for (const e of recurring.data.errors) console.error(`[cron] regla recurrente ${e.ruleId}: ${e.message}`);
  }
  const statements = await step("extractos de tarjetas", () => closeDueStatements({ today }));
  if (statements.ok) {
    for (const e of statements.data.errors) console.error(`[cron] extractos de la tarjeta ${e.cardId}: ${e.message}`);
  }
  const loanInterest = await step("intereses de préstamos", () => accrueDueLoanInterest({ today }));
  if (loanInterest.ok) {
    for (const e of loanInterest.data.errors) console.error(`[cron] intereses del préstamo ${e.loanId}: ${e.message}`);
  }
  const cdtReminders = await step("recordatorios de CDT", () => sendCdtReminders(today));
  const cardReminders = await step("recordatorios de tarjetas", () => sendCardReminders(today));
  const loanReminders = await step("recordatorios de préstamos", () => sendLoanReminders(today));
  const cleanup = await step("limpieza", async () => ({
    ...(await cleanupTelegramData()),
    ...(await cleanupAuthData()),
  }));
  return {
    ok:
      recurring.ok &&
      statements.ok &&
      loanInterest.ok &&
      cdtReminders.ok &&
      cardReminders.ok &&
      loanReminders.ok &&
      cleanup.ok,
    today,
    recurring,
    statements,
    loanInterest,
    cdtReminders,
    cardReminders,
    loanReminders,
    cleanup,
  };
}
