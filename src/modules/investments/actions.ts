"use server";

import { z } from "zod";
import { authedAction } from "@/lib/action";
import {
  brokerageAccountInput,
  instrumentInput,
  priceQuoteInput,
  tradeInput,
  updateBrokerageAccountInput,
} from "./schemas";
import * as service from "./service";

export const createBrokerageAccountAction = authedAction(brokerageAccountInput, (input, user) =>
  service.createBrokerageAccount(user.id, input),
);

export const updateBrokerageAccountAction = authedAction(updateBrokerageAccountInput, (input, user) =>
  service.updateBrokerageAccount(user.id, input),
);

export const saveInstrumentAction = authedAction(instrumentInput, (input, user) =>
  service.saveInstrument(user.id, input),
);

export const deleteInstrumentAction = authedAction(z.object({ id: z.string() }), ({ id }, user) =>
  service.deleteInstrument(user.id, id),
);

export const saveTradeAction = authedAction(tradeInput, (input, user) => service.saveTrade(user.id, input));

export const deleteTradeAction = authedAction(z.object({ id: z.string() }), ({ id }, user) =>
  service.deleteTrade(user.id, id),
);

export const upsertPriceQuoteAction = authedAction(priceQuoteInput, (input, user) =>
  service.upsertPriceQuote(user.id, input),
);

export const deletePriceQuoteAction = authedAction(z.object({ id: z.string() }), ({ id }, user) =>
  service.deletePriceQuote(user.id, id),
);
