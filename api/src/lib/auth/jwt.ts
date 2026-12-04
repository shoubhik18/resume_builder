import jwt, { type SignOptions } from "jsonwebtoken";

import { env } from "@/config/env";

export type AccessTokenClaims = {
  sub: string;
  jti: string;
};

/** Access JWT lifetime — keep in sync with ACCESS_TOKEN_TTL_MS in session.ts */
const signOptions: SignOptions = { expiresIn: "20m" };

export function signAccessToken(claims: AccessTokenClaims): string {
  return jwt.sign({ sub: claims.sub, jti: claims.jti, typ: "access" }, env.jwtSecret, signOptions);
}

export function verifyAccessToken(token: string): AccessTokenClaims | null {
  try {
    const decoded = jwt.verify(token, env.jwtSecret);
    if (typeof decoded === "string") return null;
    if ((decoded as any).typ !== "access") return null;
    if (typeof decoded.sub !== "string" || typeof decoded.jti !== "string") return null;
    return { sub: decoded.sub, jti: decoded.jti };
  } catch {
    return null;
  }
}
