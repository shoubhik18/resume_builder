import { eq } from "drizzle-orm";
import crypto from "crypto";
import path from "path";

import { db } from "@/db";
import { users } from "@/db/schema";
import { hashPassword, verifyPassword } from "@/lib/password";
import {
  createSession,
  deleteSessionByRefreshToken,
  refreshSession,
  type SessionTokens,
} from "@/lib/auth/session";
import { deleteSessionForToken } from "@/services/auth";
import { sendPasswordResetEmail } from "@/services/mailer";
import {
  buildAvatarObjectKey,
  deleteObjectKey,
  getObjectBytes,
  isAvatarObjectKey,
  isS3Configured,
  putObjectBytes,
} from "@/services/storage/resume-file-storage";
import type { SignupInput, LoginInput, ChangePasswordInput, ResetPasswordInput } from "./auth.schema";
import type { UserDto } from "./auth.types";

const ALLOWED_AVATAR_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export function isValidImageMagicBytes(buffer: Buffer): boolean {
  if (!buffer || buffer.length < 12) return false;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return true;
  }
  // PNG: 89 50 4E 47
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return true;
  }
  // GIF: GIF8
  if (buffer.subarray(0, 4).toString("ascii") === "GIF8") {
    return true;
  }
  // WEBP: "RIFF" at offset 0, "WEBP" at offset 8
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return true;
  }
  return false;
}

/** Map DB-stored image value to a browser-usable URL. */
export function resolveUserImageUrl(userId: string, stored: string | null | undefined): string | null {
  if (!stored) return null;
  if (stored.startsWith("data:")) return stored; // legacy base64 until re-upload
  if (stored.startsWith("http://") || stored.startsWith("https://") || stored.startsWith("/")) {
    return stored;
  }
  if (isAvatarObjectKey(stored)) {
    return `/api/auth/users/${userId}/avatar`;
  }
  return stored;
}

function toUserDto(account: {
  id: string;
  fullName: string;
  email: string;
  imageUrl?: string | null;
  role?: string | null;
}): UserDto {
  return {
    id: account.id,
    fullName: account.fullName,
    email: account.email,
    imageUrl: resolveUserImageUrl(account.id, account.imageUrl),
    role: account.role || "USER",
  };
}

export type AuthTokensResult = {
  user: UserDto;
  accessToken: string;
  refreshToken: string;
  /** @deprecated use accessToken — kept briefly for older clients */
  token: string;
};

function withTokens(user: UserDto, tokens: SessionTokens): AuthTokensResult {
  return {
    user,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    token: tokens.accessToken,
  };
}

export class AuthService {
  async signup(data: SignupInput): Promise<AuthTokensResult> {
    const normalizedEmail = data.email.trim().toLowerCase();
    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, normalizedEmail)).limit(1);

    if (existing.length > 0) {
      const err = new Error("An account with this email already exists.") as Error & { code: string; status: number };
      err.code = "EMAIL_EXISTS";
      err.status = 409;
      throw err;
    }

    const [user] = await db
      .insert(users)
      .values({
        fullName: data.fullName.trim(),
        email: normalizedEmail,
        password: await hashPassword(data.password),
        role: "USER",
      })
      .returning({ id: users.id, fullName: users.fullName, email: users.email, role: users.role });

    const tokens = await createSession(user.id);
    return withTokens({ ...user, role: user.role || "USER" }, tokens);
  }

  async login(data: LoginInput): Promise<AuthTokensResult> {
    const userRows = await db
      .select()
      .from(users)
      .where(eq(users.email, data.email.trim().toLowerCase()))
      .limit(1);
    const account = userRows[0];

    const isValid = account ? await verifyPassword(data.password, account.password) : false;

    if (!account || !isValid) {
      const err = new Error("Invalid email or password.") as Error & { code: string; status: number };
      err.code = "INVALID_CREDENTIALS";
      err.status = 401;
      throw err;
    }

    const tokens = await createSession(account.id);
    return withTokens(toUserDto(account), tokens);
  }

  async refresh(rawRefreshToken: string): Promise<SessionTokens> {
    return refreshSession(rawRefreshToken);
  }

  async logout(sessionToken?: string, refreshToken?: string): Promise<void> {
    if (sessionToken) {
      await deleteSessionForToken(sessionToken);
    }
    if (refreshToken) {
      await deleteSessionByRefreshToken(refreshToken);
    }
  }

  async deleteAccount(userId: string, passwordVerify: string): Promise<void> {
    const [account] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!account || !(await verifyPassword(passwordVerify, account.password))) {
      const err = new Error("Current password is incorrect.") as Error & { code: string; status: number };
      err.code = "INVALID_CREDENTIALS";
      err.status = 401;
      throw err;
    }
    await db.delete(users).where(eq(users.id, account.id));
  }

  async changePassword(userId: string, data: ChangePasswordInput): Promise<void> {
    const [account] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!account) {
      const err = new Error("User account not found.") as Error & { code: string; status: number };
      err.code = "NOT_FOUND";
      err.status = 404;
      throw err;
    }

    const isValid = await verifyPassword(data.currentPassword, account.password);

    if (!isValid) {
      const err = new Error("Current password is incorrect.") as Error & { code: string; status: number };
      err.code = "INVALID_CREDENTIALS";
      err.status = 400;
      throw err;
    }

    const hashedPassword = await hashPassword(data.newPassword);
    await db.update(users).set({ password: hashedPassword }).where(eq(users.id, userId));
  }

  async updateProfile(userId: string, data: { fullName?: string; imageUrl?: string | null }): Promise<UserDto> {
    const updateValues: Record<string, any> = {};
    if (typeof data.fullName === "string" && data.fullName.trim()) {
      updateValues.fullName = data.fullName.trim();
    }
    // Reject base64 blobs — avatars must go through POST /auth/profile/avatar (S3).
    // Allow null to clear, or keep external/http URLs. Ignore data: URLs here.
    if (data.imageUrl === null) {
      const [existing] = await db
        .select({ imageUrl: users.imageUrl })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
      if (isAvatarObjectKey(existing?.imageUrl)) {
        await deleteObjectKey(existing!.imageUrl!).catch(() => {
          console.error("[Avatar] Failed to delete S3 object on profile clear.");
        });
      }
      updateValues.imageUrl = null;
    } else if (typeof data.imageUrl === "string") {
      const trimmed = data.imageUrl.trim();
      if (trimmed.startsWith("data:")) {
        const err = new Error("Upload the image file instead of embedding it. Use the profile avatar endpoint.") as Error & {
          code: string;
          status: number;
        };
        err.code = "IMAGE_UPLOAD_REQUIRED";
        err.status = 400;
        throw err;
      }
      if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
        updateValues.imageUrl = trimmed;
      }
    }

    if (Object.keys(updateValues).length > 0) {
      await db.update(users).set(updateValues).where(eq(users.id, userId));
    }

    const [account] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!account) {
      const err = new Error("User account not found.") as Error & { code: string; status: number };
      err.code = "NOT_FOUND";
      err.status = 404;
      throw err;
    }

    return toUserDto(account);
  }

  async uploadAvatar(
    userId: string,
    file: { buffer: Buffer; mimetype: string; originalname: string }
  ): Promise<UserDto> {
    if (!isS3Configured()) {
      const err = new Error("Image storage is not configured on the server.") as Error & {
        code: string;
        status: number;
      };
      err.code = "STORAGE_NOT_CONFIGURED";
      err.status = 503;
      throw err;
    }

    const mime = (file.mimetype || "").toLowerCase();
    const extFromMime = ALLOWED_AVATAR_MIME[mime];
    if (!extFromMime) {
      const err = new Error("Only JPEG, PNG, WEBP, or GIF images are allowed.") as Error & {
        code: string;
        status: number;
      };
      err.code = "INVALID_IMAGE_TYPE";
      err.status = 400;
      throw err;
    }

    if (!file.buffer?.length) {
      const err = new Error("Empty image file.") as Error & { code: string; status: number };
      err.code = "INVALID_IMAGE";
      err.status = 400;
      throw err;
    }

    if (file.buffer.length > 2 * 1024 * 1024) {
      const err = new Error("Image must be smaller than 2 MB.") as Error & { code: string; status: number };
      err.code = "IMAGE_TOO_LARGE";
      err.status = 400;
      throw err;
    }

    if (!isValidImageMagicBytes(file.buffer)) {
      const err = new Error("Invalid image file format. Only valid JPEG, PNG, WEBP, or GIF images are allowed.") as Error & {
        code: string;
        status: number;
      };
      err.code = "INVALID_IMAGE_MAGIC";
      err.status = 400;
      throw err;
    }

    const [existing] = await db
      .select({ imageUrl: users.imageUrl })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!existing) {
      const err = new Error("User account not found.") as Error & { code: string; status: number };
      err.code = "NOT_FOUND";
      err.status = 404;
      throw err;
    }

    const ext = path.extname(file.originalname || "").replace(".", "") || extFromMime;
    const key = buildAvatarObjectKey(userId, ALLOWED_AVATAR_MIME[`image/${ext}`] ? ext : extFromMime);
    await putObjectBytes(key, file.buffer, mime);

    try {
      await db.update(users).set({ imageUrl: key }).where(eq(users.id, userId));
    } catch (error) {
      await deleteObjectKey(key).catch(() => {
        console.error("[Avatar] Compensating delete failed after DB write error.");
      });
      throw error;
    }

    if (isAvatarObjectKey(existing.imageUrl) && existing.imageUrl !== key) {
      await deleteObjectKey(existing.imageUrl!).catch(() => {
        console.error("[Avatar] Failed to delete previous avatar object.");
      });
    }

    const [account] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    return toUserDto(account!);
  }

  async deleteAvatar(userId: string): Promise<UserDto> {
    const [existing] = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!existing) {
      const err = new Error("User account not found.") as Error & { code: string; status: number };
      err.code = "NOT_FOUND";
      err.status = 404;
      throw err;
    }

    if (isAvatarObjectKey(existing.imageUrl)) {
      await deleteObjectKey(existing.imageUrl!).catch(() => {
        console.error("[Avatar] Failed to delete S3 object.");
      });
    }

    await db.update(users).set({ imageUrl: null }).where(eq(users.id, userId));
    return toUserDto({ ...existing, imageUrl: null });
  }

  async getAvatarObject(
    userId: string
  ): Promise<{ body: Buffer; contentType: string } | null> {
    const [account] = await db
      .select({ imageUrl: users.imageUrl })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!account?.imageUrl || !isAvatarObjectKey(account.imageUrl)) {
      return null;
    }
    if (!isS3Configured()) return null;
    const { body, contentType } = await getObjectBytes(account.imageUrl);
    const ext = path.extname(account.imageUrl).toLowerCase();
    const fallback =
      ext === ".png"
        ? "image/png"
        : ext === ".webp"
          ? "image/webp"
          : ext === ".gif"
            ? "image/gif"
            : "image/jpeg";
    return { body, contentType: contentType || fallback };
  }

  async forgotPassword(email: string): Promise<{ message: string; previewUrl?: string | false }> {
    const normalizedEmail = email.trim().toLowerCase();
    const [account] = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);

    if (!account) {
      // Return success response to prevent email enumeration
      return { message: "If an account exists with that email, a password reset link has been dispatched." };
    }

    const rawResetToken = crypto.randomBytes(32).toString("hex");
    const hashedToken = crypto.createHash("sha256").update(rawResetToken).digest("hex");
    const resetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await db
      .update(users)
      .set({
        resetPasswordToken: hashedToken,
        resetPasswordExpires: resetExpires,
      })
      .where(eq(users.id, account.id));

    const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
    const resetUrl = `${frontendUrl}/signin?resetToken=${rawResetToken}&email=${encodeURIComponent(account.email)}`;

    try {
      const emailResult = await sendPasswordResetEmail({
        to: account.email,
        resetUrl,
        fullName: account.fullName,
      });
      return {
        message: "If an account exists with that email, a password reset link has been dispatched.",
        previewUrl: process.env.NODE_ENV === "development" ? emailResult.previewUrl : undefined,
      };
    } catch (mailError) {
      console.error("[AuthService] Password reset email dispatch failed:", (mailError as Error)?.message || "Mailer delivery failure");
      // Roll back and invalidate the token on mail failure so no orphan active token remains
      await db
        .update(users)
        .set({
          resetPasswordToken: null,
          resetPasswordExpires: null,
        })
        .where(eq(users.id, account.id));

      const err = new Error("Unable to process password reset request at this time. Please try again later.") as Error & {
        code: string;
        status: number;
      };
      err.code = "SERVICE_UNAVAILABLE";
      err.status = 503;
      throw err;
    }
  }

  async resetPassword(data: ResetPasswordInput): Promise<void> {
    const incomingHash = crypto.createHash("sha256").update(data.token.trim()).digest("hex");
    const [account] = await db
      .select()
      .from(users)
      .where(eq(users.resetPasswordToken, incomingHash))
      .limit(1);

    if (
      !account ||
      !account.resetPasswordExpires ||
      new Date(account.resetPasswordExpires).getTime() < Date.now()
    ) {
      const err = new Error("Password reset link is invalid or has expired. Please request a new one.") as Error & {
        code: string;
        status: number;
      };
      err.code = "INVALID_TOKEN";
      err.status = 400;
      throw err;
    }

    const hashedPassword = await hashPassword(data.newPassword);
    await db
      .update(users)
      .set({
        password: hashedPassword,
        resetPasswordToken: null,
        resetPasswordExpires: null,
      })
      .where(eq(users.id, account.id));
  }

  async handleGoogleDemo(): Promise<AuthTokensResult> {
    const demoEmail = "demo.google.user@gmail.com";
    const demoName = "Google Test User";

    const existing = await db.select().from(users).where(eq(users.email, demoEmail)).limit(1);
    let user: UserDto;

    if (existing.length > 0) {
      user = { id: existing[0].id, fullName: existing[0].fullName, email: existing[0].email, role: existing[0].role || "USER" };
    } else {
      const [newUser] = await db
        .insert(users)
        .values({
          fullName: demoName,
          email: demoEmail,
          password: await hashPassword(crypto.randomUUID()),
        })
        .returning({ id: users.id, fullName: users.fullName, email: users.email });
      user = newUser;
    }

    const tokens = await createSession(user.id);
    return withTokens({ ...user, role: user.role || "USER" }, tokens);
  }

  async handleGoogleCredential(credential: string): Promise<AuthTokensResult> {
    const verifyRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    const payload = (await verifyRes.json()) as {
      email?: string;
      name?: string;
      sub?: string;
      aud?: string;
      iss?: string;
      email_verified?: string | boolean;
      exp?: string;
    };

    const expectedClientId = process.env.GOOGLE_CLIENT_ID;
    const isValidAud = !expectedClientId || payload.aud === expectedClientId;
    const isValidIss = !payload.iss || payload.iss === "accounts.google.com" || payload.iss === "https://accounts.google.com";
    const isEmailVerified = payload.email_verified === "true" || payload.email_verified === true;

    if (!verifyRes.ok || !payload.email || !isValidAud || !isValidIss || !isEmailVerified) {
      const err = new Error("Invalid, untrusted, or unverified Google token.") as Error & { code: string; status: number };
      err.code = "INVALID_GOOGLE_TOKEN";
      err.status = 401;
      throw err;
    }

    const normalizedEmail = payload.email.trim().toLowerCase();
    const fullName = payload.name || "Google User";

    const existing = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
    let user: UserDto;

    if (existing.length > 0) {
      user = { id: existing[0].id, fullName: existing[0].fullName, email: existing[0].email, role: existing[0].role || "USER" };
    } else {
      const [newUser] = await db
        .insert(users)
        .values({
          fullName,
          email: normalizedEmail,
          password: await hashPassword(crypto.randomUUID()),
          role: "USER",
        })
        .returning({ id: users.id, fullName: users.fullName, email: users.email, role: users.role });
      user = { ...newUser, role: newUser.role || "USER" };
    }

    const tokens = await createSession(user.id);
    return withTokens({ ...user, role: user.role || "USER" }, tokens);
  }
}

export const authService = new AuthService();

