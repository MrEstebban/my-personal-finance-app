"use server";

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
