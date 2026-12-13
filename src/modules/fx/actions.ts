"use server";

import { z } from "zod";
import { authedAction } from "@/lib/action";
import { exchangeRateInput } from "./schemas";
import * as service from "./service";

export const upsertExchangeRateAction = authedAction(exchangeRateInput, (input, user) =>
  service.upsertExchangeRate(user.id, input),
);

export const deleteExchangeRateAction = authedAction(z.object({ id: z.string() }), ({ id }, user) =>
  service.deleteExchangeRate(user.id, id),
);
