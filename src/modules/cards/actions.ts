"use server";

import { z } from "zod";
import { authedAction } from "@/lib/action";
import {
  adjustCardDebtInput,
  cardChargeInput,
  cardCycleInput,
  cardReminderInput,
  createCardInput,
  installmentPlanInput,
  payCardInput,
  recordStatementInput,
  settleInstallmentPlanInput,
  updateCardInput,
  updateInstallmentPlanInput,
} from "./schemas";
import * as installments from "./installments";
import * as service from "./service";
import * as statements from "./statements";

export const createCardAction = authedAction(createCardInput, (input, user) => service.createCard(user.id, input));

export const updateCardAction = authedAction(updateCardInput, (input, user) => service.updateCard(user.id, input));

export const setCardArchivedAction = authedAction(
  z.object({ id: z.string(), archived: z.boolean() }),
  ({ id, archived }, user) => service.setCardArchived(user.id, id, archived),
);

export const deleteCardAction = authedAction(z.object({ id: z.string() }), ({ id }, user) =>
  service.deleteCard(user.id, id),
);

export const setCardCycleAction = authedAction(cardCycleInput, (input, user) => service.setCardCycle(user.id, input));

export const deleteCardCycleAction = authedAction(
  z.object({ cardId: z.string(), cycleId: z.string() }),
  ({ cardId, cycleId }, user) => service.deleteCardCycle(user.id, cardId, cycleId),
);

export const recordCardChargeAction = authedAction(cardChargeInput, (input, user) =>
  service.recordCardCharge(user.id, input),
);

export const recordStatementAction = authedAction(recordStatementInput, (input, user) =>
  statements.recordStatement(user.id, input),
);

export const payCardAction = authedAction(payCardInput, (input, user) => statements.payCard(user.id, input));

export const undoCardPaymentAction = authedAction(z.object({ transactionId: z.string() }), ({ transactionId }, user) =>
  statements.undoCardPayment(user.id, transactionId),
);

export const adjustCardDebtAction = authedAction(adjustCardDebtInput, (input, user) =>
  service.adjustCardDebt(user.id, input),
);

export const setCardReminderDaysAction = authedAction(cardReminderInput, ({ days }, user) =>
  service.setCardReminderDays(user.id, days === 0 ? null : days),
);

export const createInstallmentPlanAction = authedAction(installmentPlanInput, (input, user) =>
  installments.createInstallmentPlan(user.id, input),
);

export const updateInstallmentPlanAction = authedAction(updateInstallmentPlanInput, (input, user) =>
  installments.updateInstallmentPlan(user.id, input),
);

export const settleInstallmentPlanAction = authedAction(settleInstallmentPlanInput, (input, user) =>
  installments.settleInstallmentPlan(user.id, input),
);

export const deleteInstallmentPlanAction = authedAction(z.object({ id: z.string() }), ({ id }, user) =>
  installments.deleteInstallmentPlan(user.id, id),
);
