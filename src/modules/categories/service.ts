import "server-only";
import type { z } from "zod";
import type { CategoryKind } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { UserError } from "@/lib/action-result";
import type { categoryInput } from "./schemas";

export async function listCategories(userId: string, options: { kind?: CategoryKind; includeArchived?: boolean } = {}) {
  return db.category.findMany({
    where: {
      userId,
      ...(options.kind ? { kind: options.kind } : {}),
      ...(options.includeArchived ? {} : { archived: false }),
    },
    orderBy: [{ kind: "asc" }, { name: "asc" }],
  });
}

export type CategoryOption = {
  id: string;
  name: string;
  kind: CategoryKind;
  color: string | null;
  icon: string | null;
};

export async function listCategoryOptions(userId: string): Promise<CategoryOption[]> {
  return db.category.findMany({
    where: { userId, archived: false },
    select: { id: true, name: true, kind: true, color: true, icon: true },
    orderBy: { name: "asc" },
  });
}

export async function saveCategory(userId: string, input: z.output<typeof categoryInput>) {
  const duplicate = await db.category.findFirst({
    where: {
      userId,
      kind: input.kind,
      name: { equals: input.name, mode: "insensitive" },
      NOT: input.id ? { id: input.id } : undefined,
    },
  });
  if (duplicate) throw new UserError("Ya existe una categoría con ese nombre");
  const { id, ...data } = input;
  if (id) {
    const updated = await db.category.updateMany({ where: { id, userId }, data });
    if (!updated.count) throw new UserError("La categoría no existe");
    return { id };
  }
  const created = await db.category.create({ data: { ...data, userId } });
  return { id: created.id };
}

/** Archivar conserva el historial; las categorías no se borran si tienen movimientos. */
export async function setCategoryArchived(userId: string, id: string, archived: boolean) {
  await db.category.updateMany({ where: { id, userId }, data: { archived } });
}
