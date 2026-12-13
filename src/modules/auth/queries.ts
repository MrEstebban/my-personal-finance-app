import "server-only";
import { db } from "@/lib/db";

export async function getSecurityOverview(userId: string, username: string) {
  const [sessions, attempts, codesLeft] = await Promise.all([
    db.session.findMany({
      where: { userId, expiresAt: { gt: new Date() } },
      orderBy: { lastSeenAt: "desc" },
      select: { id: true, userAgent: true, ip: true, createdAt: true, lastSeenAt: true },
    }),
    db.loginAttempt.findMany({
      where: { username },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, ip: true, success: true, createdAt: true },
    }),
    db.recoveryCode.count({ where: { userId, usedAt: null } }),
  ]);
  return {
    sessions: sessions.map((s) => ({
      ...s,
      createdAt: s.createdAt.toISOString(),
      lastSeenAt: s.lastSeenAt.toISOString(),
    })),
    attempts: attempts.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
    recoveryCodesLeft: codesLeft,
  };
}

export type SecurityOverview = Awaited<ReturnType<typeof getSecurityOverview>>;
