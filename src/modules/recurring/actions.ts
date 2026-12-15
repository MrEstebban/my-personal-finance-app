"use server";

import { z } from "zod";
import { authedAction } from "@/lib/action";
import {
  recurringRuleActiveInput,
  recurringRuleInput,
  updateRecurringRuleInput,
} from "./schemas";
import * as service from "./service";

export const createRecurringRuleAction = authedAction(
  recurringRuleInput,
  (input, user) => service.createRecurringRule(user.id, input),
);

export const updateRecurringRuleAction = authedAction(
  updateRecurringRuleInput,
  (input, user) => service.updateRecurringRule(user.id, input),
);

export const setRecurringRuleActiveAction = authedAction(
  recurringRuleActiveInput,
  ({ id, active }, user) => service.setRecurringRuleActive(user.id, id, active),
);

export const deleteRecurringRuleAction = authedAction(
  z.object({ id: z.string() }),
  ({ id }, user) => service.deleteRecurringRule(user.id, id),
);

/** Pone al día ahora las reglas del usuario (sin esperar al cron diario). */
export const runMyRecurringAction = authedAction(z.object({}), (_input, user) =>
  service.runDueRecurring({ userId: user.id }),
);
