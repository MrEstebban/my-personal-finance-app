"use server";

import { z } from "zod";
import { authedAction } from "@/lib/action";
import { addPocketRateInput, createPocketInput, registerPocketYieldInput, updatePocketInput } from "./schemas";
import * as service from "./service";

export const createPocketAction = authedAction(createPocketInput, (input, user) =>
  service.createPocket(user.id, input),
);

export const updatePocketAction = authedAction(updatePocketInput, (input, user) =>
  service.updatePocket(user.id, input),
);

export const addPocketRateAction = authedAction(addPocketRateInput, (input, user) =>
  service.addPocketRate(user.id, input),
);

export const deletePocketRateAction = authedAction(z.object({ id: z.string() }), ({ id }, user) =>
  service.deletePocketRate(user.id, id),
);

export const registerPocketYieldAction = authedAction(registerPocketYieldInput, (input, user) =>
  service.registerPocketYield(user.id, input),
);

export const archivePocketAction = authedAction(
  z.object({ id: z.string(), archived: z.boolean() }),
  ({ id, archived }, user) => service.setPocketArchived(user.id, id, archived),
);

export const deletePocketAction = authedAction(z.object({ id: z.string() }), ({ id }, user) =>
  service.deletePocket(user.id, id),
);
