import { z } from "zod";
import { hexColor } from "@/lib/validation";

export const institutionInput = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Ponle un nombre").max(60),
  color: hexColor,
});
