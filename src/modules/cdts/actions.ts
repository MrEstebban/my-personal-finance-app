"use server";

import { z } from "zod";
import { authedAction } from "@/lib/action";
import {
  cdtInterestPaymentInput,
  createCdtInput,
  liquidateCdtInput,
  renewCdtInput,
  revertCdtInterestPaymentInput,
  updateCdtInput,
} from "./schemas";
import * as service from "./service";

export const createCdtAction = authedAction(createCdtInput, (input, user) => service.createCdt(user.id, input));

export const updateCdtAction = authedAction(updateCdtInput, (input, user) => service.updateCdt(user.id, input));

export const liquidateCdtAction = authedAction(liquidateCdtInput, (input, user) =>
  service.liquidateCdt(user.id, input),
);

export const payCdtInterestAction = authedAction(cdtInterestPaymentInput, (input, user) =>
  service.payCdtInterest(user.id, input),
);

export const revertCdtInterestPaymentAction = authedAction(revertCdtInterestPaymentInput, (input, user) =>
  service.revertCdtInterestPayment(user.id, input),
);

export const revertCdtLiquidationAction = authedAction(z.object({ id: z.string() }), ({ id }, user) =>
  service.revertCdtLiquidation(user.id, id),
);

export const renewCdtAction = authedAction(renewCdtInput, (input, user) => service.renewCdt(user.id, input));

export const deleteCdtAction = authedAction(z.object({ id: z.string() }), ({ id }, user) =>
  service.deleteCdt(user.id, id),
);
