import { createHash, randomBytes, randomUUID } from "crypto";
import { eq } from "drizzle-orm";

import { db } from "../../db";
import { sessions } from "../../db/schema";
import { signAccessToken, verifyAccessToken } from "./jwt";

/** Short-lived access JWT lifetime (must match jwt.ts expiresIn). */
export const ACCESS_TOKEN_TTL_MS = 1000 * 60 * 20; // 20 minutes

/** Refresh token absolute lifetime. */
export const REFRESH_TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 3; // 3 days

export type SessionTokens = {
  accessToken: string;
  refreshToken: string;
};

export function hashRefreshToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

function newRefreshToken(): string {
  return randomBytes(48).toString("base64url");
}

/** Resolves a bearer access token to the session row key (jti). Rejects opaque or invalid tokens. */
export function sessionKeyFromToken(token: string): string | null {
  const claims = verifyAccessToken(token);
  if (!claims) return null;
  return claims.jti;
}

export async function createSession(userId: string): Promise<SessionTokens> {
  const jti = randomUUID();
  const refreshToken = newRefreshToken();
  const refreshTokenHash = hashRefreshToken(refreshToken);
  const refreshExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

  await db.insert(sessions).values({
    userId,
    token: jti,
    refreshTokenHash,
    previousRefreshTokenHash: null,
    refreshExpiresAt,
    expiresAt: refreshExpiresAt,
  });

  const accessToken = signAccessToken({ sub: userId, jti });
  return { accessToken, refreshToken };
}

export async function getSession(accessToken: string) {
  const sessionKey = sessionKeyFromToken(accessToken);
  if (!sessionKey) return null;

  const result = await db.select().from(sessions).where(eq(sessions.token, sessionKey)).limit(1);
  const session = result[0];
  if (!session) return null;

  const refreshDeadline = session.refreshExpiresAt ?? session.expiresAt;
  if (refreshDeadline < new Date()) {
    await deleteSessionByJti(session.token);
    return null;
  }

  return session;
}

export async function refreshSession(rawRefreshToken: string): Promise<SessionTokens> {
  const incomingHash = hashRefreshToken(rawRefreshToken);

  // Reuse of a rotated (previous) refresh token → revoke the whole session family
  const reused = await db
    .select()
    .from(sessions)
    .where(eq(sessions.previousRefreshTokenHash, incomingHash))
    .limit(1);
  if (reused[0]) {
    await deleteSessionByJti(reused[0].token);
    const err = new Error("Refresh token reuse detected. Please sign in again.") as Error & {
      code: string;
      status: number;
    };
    err.code = "REFRESH_REUSE";
    err.status = 401;
    throw err;
  }

  const rows = await db
    .select()
    .from(sessions)
    .where(eq(sessions.refreshTokenHash, incomingHash))
    .limit(1);
  const session = rows[0];
  if (!session) {
    const err = new Error("Invalid or expired refresh token.") as Error & {
      code: string;
      status: number;
    };
    err.code = "INVALID_REFRESH";
    err.status = 401;
    throw err;
  }

  const refreshDeadline = session.refreshExpiresAt ?? session.expiresAt;
  if (refreshDeadline < new Date()) {
    await deleteSessionByJti(session.token);
    const err = new Error("Refresh token expired. Please sign in again.") as Error & {
      code: string;
      status: number;
    };
    err.code = "REFRESH_EXPIRED";
    err.status = 401;
    throw err;
  }

  const newJti = randomUUID();
  const newRefresh = newRefreshToken();
  const newHash = hashRefreshToken(newRefresh);

  await db
    .update(sessions)
    .set({
      token: newJti,
      previousRefreshTokenHash: session.refreshTokenHash,
      refreshTokenHash: newHash,
      // Keep original refreshExpiresAt (absolute 3-day window from login)
      refreshExpiresAt: refreshDeadline,
      expiresAt: refreshDeadline,
    })
    .where(eq(sessions.id, session.id));

  const accessToken = signAccessToken({ sub: session.userId, jti: newJti });
  return { accessToken, refreshToken: newRefresh };
}

export async function deleteSessionByJti(jti: string) {
  await db.delete(sessions).where(eq(sessions.token, jti));
}

export async function deleteSessionByRefreshToken(rawRefreshToken: string) {
  const hash = hashRefreshToken(rawRefreshToken);
  await db.delete(sessions).where(eq(sessions.refreshTokenHash, hash));
}

export async function deleteSession(tokenOrKey: string) {
  const sessionKey = sessionKeyFromToken(tokenOrKey) ?? tokenOrKey;
  await deleteSessionByJti(sessionKey);
}
