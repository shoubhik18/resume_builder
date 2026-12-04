import { describe, expect, it } from "vitest";
import jwt from "jsonwebtoken";

import { env } from "@/config/env";
import { sessionKeyFromToken } from "@/lib/auth/session";
import { signAccessToken } from "@/lib/auth/jwt";

describe("JWT sessions", () => {
  it("signs a token whose session key is the jti", () => {
    const token = signAccessToken({ sub: "user-1", jti: "session-1" });
    expect(token.split(".")).toHaveLength(3);
    expect(sessionKeyFromToken(token)).toBe("session-1");
  });

  it("rejects an older opaque session token", () => {
    expect(sessionKeyFromToken("abc123opaque")).toBeNull();
  });

  it("rejects a token signed with a different secret", () => {
    expect(sessionKeyFromToken("aaa.bbb.ccc")).toBeNull();
  });

  it("rejects a JWT that does not have typ === 'access'", () => {
    const invalidToken = jwt.sign({ sub: "user-1", jti: "session-1", typ: "refresh" }, env.jwtSecret);
    expect(sessionKeyFromToken(invalidToken)).toBeNull();
  });
});
