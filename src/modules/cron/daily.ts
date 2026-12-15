import "server-only";
import { todayIso, type IsoDate } from "@/lib/dates";
import { cleanupAuthData } from "@/modules/auth/cleanup";
import { runDueRecurring } from "@/modules/recurring/service";
import { cleanupTelegramData, sendCdtReminders } from "@/modules/telegram/notifications";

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
 * 2. Recordatorios de CDTs por Telegram (si hay bot configurado).
 * 3. Limpieza: códigos de vinculación y borradores vencidos, sesiones vencidas
 *    e intentos de inicio de sesión de más de 90 días.
 */
export async function runDailyJobs(today: IsoDate = todayIso()) {
  const recurring = await step("recurrentes", () => runDueRecurring({ today }));
  if (recurring.ok) {
    for (const e of recurring.data.errors) console.error(`[cron] regla recurrente ${e.ruleId}: ${e.message}`);
  }
  const cdtReminders = await step("recordatorios de CDT", () => sendCdtReminders(today));
  const cleanup = await step("limpieza", async () => ({
    ...(await cleanupTelegramData()),
    ...(await cleanupAuthData()),
  }));
  return {
    ok: recurring.ok && cdtReminders.ok && cleanup.ok,
    today,
    recurring,
    cdtReminders,
    cleanup,
  };
}
