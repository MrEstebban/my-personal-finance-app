"use server";

import { z } from "zod";
import { authedAction } from "@/lib/action";
import { accountInput, adjustBalanceInput, updateAccountInput } from "./schemas";
import * as service from "./service";

export const createAccountAction = authedAction(accountInput, (input, user) => service.createAccount(user.id, input));

export const updateAccountAction = authedAction(updateAccountInput, (input, user) =>
  service.updateAccount(user.id, input),
);

export const archiveAccountAction = authedAction(
  z.object({ id: z.string(), archived: z.boolean() }),
  ({ id, archived }, user) => service.setAccountArchived(user.id, id, archived),
);

export const deleteAccountAction = authedAction(z.object({ id: z.string() }), ({ id }, user) =>
  service.deleteAccount(user.id, id),
);

export const adjustBalanceAction = authedAction(adjustBalanceInput, (input, user) =>
  service.adjustBalance(user.id, input),
);

export const setDefaultAccountAction = authedAction(z.object({ id: z.string() }), ({ id }, user) =>
  service.setDefaultAccount(user.id, id),
);
