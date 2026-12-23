"use server";

import { z } from "zod";
import { authedAction } from "@/lib/action";
import { createLoanInput, loanMovementInput, loanReminderInput, updateLoanInput, writeOffLoanInput } from "./schemas";
import * as service from "./service";

export const createLoanAction = authedAction(createLoanInput, (input, user) => service.createLoan(user.id, input));

export const updateLoanAction = authedAction(updateLoanInput, (input, user) => service.updateLoan(user.id, input));

export const lendMoreAction = authedAction(loanMovementInput, (input, user) => service.lendMore(user.id, input));

export const recordLoanPaymentAction = authedAction(loanMovementInput, (input, user) =>
  service.recordLoanPayment(user.id, input),
);

export const writeOffLoanAction = authedAction(writeOffLoanInput, (input, user) =>
  service.writeOffLoan(user.id, input),
);

export const undoLoanWriteOffAction = authedAction(z.object({ id: z.string() }), ({ id }, user) =>
  service.undoLoanWriteOff(user.id, id),
);

export const setLoanArchivedAction = authedAction(
  z.object({ id: z.string(), archived: z.boolean() }),
  ({ id, archived }, user) => service.setLoanArchived(user.id, id, archived),
);

export const deleteLoanAction = authedAction(z.object({ id: z.string() }), ({ id }, user) =>
  service.deleteLoan(user.id, id),
);

export const setLoanReminderDaysAction = authedAction(loanReminderInput, ({ days }, user) =>
  service.setLoanReminderDays(user.id, days === 0 ? null : days),
);
