"use server";

import { z } from "zod";
import { authedAction } from "@/lib/action";
import { categoryInput } from "./schemas";
import { saveCategory, setCategoryArchived } from "./service";

export const saveCategoryAction = authedAction(categoryInput, (input, user) => saveCategory(user.id, input));

export const archiveCategoryAction = authedAction(
  z.object({ id: z.string(), archived: z.boolean() }),
  ({ id, archived }, user) => setCategoryArchived(user.id, id, archived),
);
