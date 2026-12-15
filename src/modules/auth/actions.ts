"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { authedAction } from "@/lib/action";
import { fail, UserError, type ActionResult } from "@/lib/action-result";
import { hashPassword, verifyPassword } from "./password";
import { changePasswordInput, passwordAndCodeInput, passwordInput, totpCodeInput } from "./schemas";
import { isLoginBlocked, recordLoginAttempt } from "./rate-limit";
import { clearPreAuth, clientIp, createSession, destroyCurrentSession, getPreAuthUserId, setPreAuth } from "./session";
import {
  generateRecoveryCodes,
  hashRecoveryCode,
  newTotpSecret,
  TOTP_UNREADABLE_HELP,
  TotpSecretUnreadableError,
  totpQrDataUrl,
  verifyTotp,
} from "./totp";

const BLOCKED_MSG = "Demasiados intentos fallidos. Espera 15 minutos e intenta de nuevo.";

// ───────────── Login ─────────────

const loginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1, "Ingresa tu usuario"),
  password: z.string().min(1, "Ingresa tu contraseña"),
});

export async function loginAction(input: z.input<typeof loginSchema>): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { username, password } = parsed.data;
  const ip = await clientIp();

  if (await isLoginBlocked(username, ip)) return fail(BLOCKED_MSG);

  const user = await db.user.findUnique({ where: { username } });
  const valid = await verifyPassword(password, user?.passwordHash);
  if (!user || !valid) {
    await recordLoginAttempt(username, ip, false);
    return fail("Usuario o contraseña incorrectos");
  }

  if (user.totpEnabled) {
    await setPreAuth(user.id);
    redirect("/login/2fa");
  }

  await recordLoginAttempt(username, ip, true);
  await createSession(user.id);
  redirect("/resumen");
}

const twoFactorSchema = z.object({
  code: z.string().trim().min(6, "Ingresa el código").max(12),
});

/** Segundo paso del login: código de Google Authenticator o código de recuperación. */
export async function verifyTwoFactorAction(input: z.input<typeof twoFactorSchema>): Promise<ActionResult> {
  const parsed = twoFactorSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);

  const userId = await getPreAuthUserId();
  if (!userId) redirect("/login?expired=1");

  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user?.totpSecretEnc || !user.totpEnabled) redirect("/login");

  const ip = await clientIp();
  if (await isLoginBlocked(user.username, ip)) return fail(BLOCKED_MSG);

  const code = parsed.data.code;
  let accepted = false;
  if (/^\d{3}\s?\d{3}$/.test(code)) {
    let step: number | null;
    try {
      step = await verifyTotp(user.totpSecretEnc, code, user.totpLastStep);
    } catch (error) {
      if (!(error instanceof TotpSecretUnreadableError)) throw error;
      console.error("[2fa]", error.message);
      return fail(TOTP_UNREADABLE_HELP);
    }
    if (step !== null) {
      await db.user.update({ where: { id: user.id }, data: { totpLastStep: step } });
      accepted = true;
    }
  } else {
    const recovery = await db.recoveryCode.findFirst({
      where: { userId: user.id, codeHash: hashRecoveryCode(code), usedAt: null },
    });
    if (recovery) {
      await db.recoveryCode.update({ where: { id: recovery.id }, data: { usedAt: new Date() } });
      accepted = true;
    }
  }

  if (!accepted) {
    await recordLoginAttempt(user.username, ip, false);
    return fail("Código inválido");
  }

  await recordLoginAttempt(user.username, ip, true);
  await clearPreAuth();
  await createSession(user.id);
  redirect("/resumen");
}

export async function logoutAction(): Promise<void> {
  await destroyCurrentSession();
  redirect("/login");
}

// ───────────── Contraseña ─────────────

export const changePasswordAction = authedAction(changePasswordInput, async (input, user) => {
  const record = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await verifyPassword(input.currentPassword, record.passwordHash))) {
    throw new UserError("La contraseña actual no es correcta");
  }
  await db.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(input.newPassword) },
  });
  // Cierra las demás sesiones por seguridad.
  await db.session.deleteMany({ where: { userId: user.id, id: { not: user.sessionId } } });
});

// ───────────── 2FA (TOTP) ─────────────

/** Activar el 2FA pide la contraseña: con solo una sesión robada no se puede amarrar la cuenta a otro celular. */
export const startTotpSetupAction = authedAction(passwordInput, async ({ password }, user) => {
  if (user.totpEnabled) throw new UserError("La verificación en dos pasos ya está activa");
  const record = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await verifyPassword(password, record.passwordHash))) {
    throw new UserError("Contraseña incorrecta", "password");
  }
  const { secret, encrypted } = newTotpSecret();
  await db.user.update({ where: { id: user.id }, data: { totpSecretEnc: encrypted, totpLastStep: null } });
  return { secret, qr: await totpQrDataUrl(secret, user.username) };
});

export const confirmTotpSetupAction = authedAction(totpCodeInput, async ({ code }, user) => {
  const record = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!record.totpSecretEnc) throw new UserError("Primero genera el código QR");
  const step = await verifyTotp(record.totpSecretEnc, code, null);
  if (step === null) throw new UserError("Código inválido. Revisa la hora de tu celular e intenta de nuevo.");

  const { plain, hashes } = generateRecoveryCodes();
  await db.$transaction([
    db.user.update({ where: { id: user.id }, data: { totpEnabled: true, totpLastStep: step } }),
    db.recoveryCode.deleteMany({ where: { userId: user.id } }),
    db.recoveryCode.createMany({ data: hashes.map((codeHash) => ({ userId: user.id, codeHash })) }),
  ]);
  return { recoveryCodes: plain };
});

async function assertPasswordAndCode(userId: string, password: string, code: string) {
  const record = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await verifyPassword(password, record.passwordHash))) throw new UserError("Contraseña incorrecta");
  if (!record.totpSecretEnc) throw new UserError("Código inválido");
  try {
    if ((await verifyTotp(record.totpSecretEnc, code, record.totpLastStep)) === null) {
      throw new UserError("Código inválido");
    }
  } catch (error) {
    if (error instanceof TotpSecretUnreadableError) throw new UserError(TOTP_UNREADABLE_HELP);
    throw error;
  }
}

export const disableTotpAction = authedAction(passwordAndCodeInput, async ({ password, code }, user) => {
  await assertPasswordAndCode(user.id, password, code);
  await db.$transaction([
    db.user.update({
      where: { id: user.id },
      data: { totpEnabled: false, totpSecretEnc: null, totpLastStep: null },
    }),
    db.recoveryCode.deleteMany({ where: { userId: user.id } }),
  ]);
});

export const regenerateRecoveryCodesAction = authedAction(passwordAndCodeInput, async ({ password, code }, user) => {
  await assertPasswordAndCode(user.id, password, code);
  const { plain, hashes } = generateRecoveryCodes();
  await db.$transaction([
    db.recoveryCode.deleteMany({ where: { userId: user.id } }),
    db.recoveryCode.createMany({ data: hashes.map((codeHash) => ({ userId: user.id, codeHash })) }),
  ]);
  return { recoveryCodes: plain };
});

// ───────────── Sesiones ─────────────

export const revokeSessionAction = authedAction(z.object({ sessionId: z.string() }), async ({ sessionId }, user) => {
  if (sessionId === user.sessionId) throw new UserError("Para cerrar esta sesión usa 'Cerrar sesión'");
  await db.session.deleteMany({ where: { id: sessionId, userId: user.id } });
});
