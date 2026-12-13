"use server";

import { z } from "zod";
import { authedAction } from "@/lib/action";
import { transactionInput, updateTransactionInput } from "./schemas";
import * as service from "./service";

export const createTransactionAction = authedAction(transactionInput, (input, user) =>
  service.createTransaction(user.id, input),
);

export const updateTransactionAction = authedAction(updateTransactionInput, ({ id, ...input }, user) =>
  service.updateTransaction(user.id, id, input),
);

export const deleteTransactionAction = authedAction(z.object({ id: z.string() }), ({ id }, user) =>
  service.deleteTransaction(user.id, id),
);
