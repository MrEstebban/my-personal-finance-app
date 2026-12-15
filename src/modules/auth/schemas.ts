import { z } from "zod";

export const PASSWORD_MIN_LENGTH = 10;

export const changePasswordInput = z
  .object({
    currentPassword: z.string().min(1, "Ingresa tu contraseña actual"),
    newPassword: z.string().min(PASSWORD_MIN_LENGTH, `Mínimo ${PASSWORD_MIN_LENGTH} caracteres`),
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  });

export const passwordInput = z.object({ password: z.string().min(1, "Ingresa tu contraseña") });

export const totpCodeInput = z.object({ code: z.string().trim().length(6, "El código tiene 6 dígitos") });

export const passwordAndCodeInput = z.object({
  password: z.string().min(1, "Ingresa tu contraseña"),
  code: z.string().trim().length(6, "El código tiene 6 dígitos"),
});
