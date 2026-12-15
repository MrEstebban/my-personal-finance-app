"use server";

import { z } from "zod";
import { authedAction } from "@/lib/action";
import { cardChargeInput, cardCycleInput, createCardInput, updateCardInput } from "./schemas";
import * as service from "./service";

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
