"use server";

import { z } from "zod";
import { authedAction } from "@/lib/action";
import { unlinkTelegramInput } from "./schemas";
import { createLinkCode, unlinkChat } from "./service";

export const generateTelegramLinkCodeAction = authedAction(
  z.object({}),
  async (_input, user) => {
    const { code, expiresAt } = await createLinkCode(user.id);
    return { code, expiresAt: expiresAt.toISOString() };
  },
  { revalidate: false },
);

export const unlinkTelegramChatAction = authedAction(unlinkTelegramInput, ({ id }, user) => unlinkChat(user.id, id));
