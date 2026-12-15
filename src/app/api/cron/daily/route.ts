import { env } from "@/lib/env";
import { isCronAuthorized } from "@/modules/cron/auth";
import { runDailyJobs } from "@/modules/cron/daily";

/**
 * Cron diario (vercel.json: `0 11 * * *` = 6:00 a. m. Bogotá). Pública en el
 * proxy; se protege con `Authorization: Bearer CRON_SECRET`, que Vercel envía
 * solo. Manual: `curl -H "Authorization: Bearer $CRON_SECRET" …/api/cron/daily`.
 *
 * Responde 500 si alguna tarea falló (queda visible en los logs de Vercel);
 * las demás tareas corren igual.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const { CRON_SECRET } = env();
  if (!CRON_SECRET) {
    return Response.json({ ok: false, error: "CRON_SECRET no configurado" }, { status: 503 });
  }
  if (!isCronAuthorized(request.headers.get("authorization"), CRON_SECRET)) {
    return Response.json({ ok: false, error: "No autorizado" }, { status: 401 });
  }

  const result = await runDailyJobs();
  return Response.json(result, { status: result.ok ? 200 : 500 });
}
