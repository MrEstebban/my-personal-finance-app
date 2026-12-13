"use server";

import { z } from "zod";
import { authedAction } from "@/lib/action";
import { deleteSnapshotInput, fundInput, fundSnapshotInput, updateFundInput } from "./schemas";
import * as service from "./service";

export const createFundAction = authedAction(fundInput, (input, user) => service.createFund(user.id, input));

export const updateFundAction = authedAction(updateFundInput, (input, user) => service.updateFund(user.id, input));

export const saveFundSnapshotAction = authedAction(fundSnapshotInput, (input, user) =>
  service.saveFundSnapshot(user.id, input),
);

export const deleteFundSnapshotAction = authedAction(deleteSnapshotInput, ({ snapshotId }, user) =>
  service.deleteFundSnapshot(user.id, snapshotId),
);

export const resyncFundAction = authedAction(z.object({ id: z.string() }), ({ id }, user) =>
  service.resyncFund(user.id, id),
);

export const archiveFundAction = authedAction(
  z.object({ id: z.string(), archived: z.boolean() }),
  ({ id, archived }, user) => service.setFundArchived(user.id, id, archived),
);

export const deleteFundAction = authedAction(z.object({ id: z.string() }), ({ id }, user) =>
  service.deleteFund(user.id, id),
);
