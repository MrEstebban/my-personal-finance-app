import "server-only";
import { db } from "@/lib/db";
import { fromDbDate, todayIso, toDbDate, type IsoDate } from "@/lib/dates";
import { toNumber } from "@/lib/money";

/**
 * Fuentes de precios de los instrumentos.
 *
 * Hoy los precios se registran a mano (PriceQuote con source MANUAL). Esta
 * interfaz deja listo el punto de extensión para traerlos de una API sin
 * tocar el resto de la app: las consultas de valoración solo leen PriceQuote.
 */

export type Quote = { ticker: string; date: IsoDate; price: number; currency: "COP" | "USD" };

export interface PriceProvider {
  /** Último precio conocido ≤ `date` de cada ticker. Los tickers sin precio no vienen en el Map. */
  getQuotes(tickers: string[], date: IsoDate): Promise<Map<string, Quote>>;
}

/** Lee las cotizaciones registradas en la BD (manuales o importadas). */
export class ManualPriceProvider implements PriceProvider {
  constructor(private readonly userId: string) {}

  async getQuotes(tickers: string[], date: IsoDate = todayIso()): Promise<Map<string, Quote>> {
    const result = new Map<string, Quote>();
    if (!tickers.length) return result;
    const instruments = await db.instrument.findMany({
      where: { userId: this.userId, ticker: { in: tickers.map((t) => t.toUpperCase()) } },
      select: {
        ticker: true,
        currency: true,
        prices: { where: { date: { lte: toDbDate(date) } }, orderBy: { date: "desc" }, take: 1 },
      },
    });
    for (const i of instruments) {
      const last = i.prices[0];
      if (last)
        result.set(i.ticker, {
          ticker: i.ticker,
          date: fromDbDate(last.date),
          price: toNumber(last.price),
          currency: i.currency,
        });
    }
    return result;
  }
}

/*
 * ── Cómo conectar una API de precios en el futuro (NO implementado) ──
 *
 * 1. Crear un proveedor que implemente PriceProvider, por ejemplo:
 *
 *    export class AlphaVantagePriceProvider implements PriceProvider {
 *      constructor(private readonly apiKey = process.env.ALPHAVANTAGE_API_KEY!) {}
 *      async getQuotes(tickers: string[], date: IsoDate) {
 *        // GET https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=VOO&apikey=...
 *        // (o la API de Yahoo Finance). Respetar el límite de llamadas por minuto
 *        // del plan gratuito y mapear la respuesta a Quote.
 *      }
 *    }
 *
 * 2. Un job diario guarda lo obtenido como PriceQuote con source "API":
 *
 *    // src/app/api/cron/prices/route.ts
 *    export async function GET(request: Request) {
 *      if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
 *        return new Response("No autorizado", { status: 401 });
 *      }
 *      for (const user of await db.user.findMany({ select: { id: true } })) {
 *        const instruments = await db.instrument.findMany({ where: { userId: user.id } });
 *        const quotes = await provider.getQuotes(instruments.map((i) => i.ticker), todayIso());
 *        // upsert en PriceQuote por (instrumentId, date) con source: "API",
 *        // sin pisar una cotización MANUAL del mismo día.
 *      }
 *      return Response.json({ ok: true });
 *    }
 *
 * 3. Programarlo en vercel.json (después del cierre del mercado de EE. UU.):
 *
 *    { "crons": [{ "path": "/api/cron/prices", "schedule": "0 23 * * 1-5" }] }
 *
 * La valoración (positions.ts) no cambia: sigue tomando el último precio ≤ fecha.
 */
