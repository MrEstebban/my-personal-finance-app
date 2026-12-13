"use server";

import { z } from "zod";
import { authedAction } from "@/lib/action";
import { institutionInput } from "./schemas";
import { deleteInstitution, saveInstitution } from "./service";

export const saveInstitutionAction = authedAction(institutionInput, (input, user) => saveInstitution(user.id, input));

export const deleteInstitutionAction = authedAction(z.object({ id: z.string() }), ({ id }, user) =>
  deleteInstitution(user.id, id),
);
