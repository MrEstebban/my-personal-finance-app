import "server-only";
import type { z } from "zod";
import { db } from "@/lib/db";
import { UserError } from "@/lib/action-result";
import type { institutionInput } from "./schemas";

export async function listInstitutions(userId: string) {
  return db.institution.findMany({
    where: { userId },
    orderBy: { name: "asc" },
    include: { _count: { select: { accounts: true } } },
  });
}

export async function saveInstitution(userId: string, input: z.output<typeof institutionInput>) {
  const duplicate = await db.institution.findFirst({
    where: { userId, name: { equals: input.name, mode: "insensitive" }, NOT: input.id ? { id: input.id } : undefined },
  });
  if (duplicate) throw new UserError("Ya existe una entidad con ese nombre");
  if (input.id) {
    const updated = await db.institution.updateMany({
      where: { id: input.id, userId },
      data: { name: input.name, color: input.color },
    });
    if (!updated.count) throw new UserError("La entidad no existe");
    return { id: input.id };
  }
  const created = await db.institution.create({ data: { userId, name: input.name, color: input.color } });
  return { id: created.id };
}

export async function deleteInstitution(userId: string, id: string) {
  // Las cuentas asociadas quedan sin entidad (onDelete: SetNull).
  await db.institution.deleteMany({ where: { id, userId } });
}
