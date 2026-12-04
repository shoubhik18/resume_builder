import { Request, Response, NextFunction } from "express";
import crypto from "crypto";

import { authService, resolveUserImageUrl } from "./auth.service";
import {
  signupSchema,
  loginSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from "./auth.schema";

/** OAuth CSRF state cookie only — auth tokens are not set as cookies. */
export const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 1000 * 60 * 10, // 10 minutes for oauth_state
};

export class AuthController {
  getSession(_req: Request, res: Response): void {
    const rawUser = res.locals.user;
    if (rawUser) {
      const role = rawUser.role || "USER";
      res.json({
        user: {
          id: rawUser.id,
          fullName: rawUser.fullName,
          email: rawUser.email,
          imageUrl: resolveUserImageUrl(String(rawUser.id), rawUser.imageUrl || null),
          role,
        },
      });
    } else {
      res.json({ user: null });
    }
  }

  async signup(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = signupSchema.safeParse(req.body);
      if (!result.success) {
        res.status(400).json({
          error: "VALIDATION_ERROR",
          message: result.error.issues[0]?.message || "Please check your signup details.",
          issues: result.error.issues,
        });
        return;
      }

      const { user, accessToken, refreshToken, token } = await authService.signup(result.data);
      res.status(201).json({
        message: "Account created successfully.",
        user,
        accessToken,
        refreshToken,
        token,
      });
    } catch (error: any) {
      if (error?.status) {
        res.status(error.status).json({ error: error.code, message: error.message });
        return;
      }
      next(error);
    }
  }

  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = loginSchema.safeParse(req.body);
      if (!result.success) {
        res.status(400).json({
          error: "VALIDATION_ERROR",
          message: "Please enter a valid email and password.",
        });
        return;
      }

      const { user, accessToken, refreshToken, token } = await authService.login(result.data);
      res.json({
        message: "Login successful.",
        user,
        accessToken,
        refreshToken,
        token,
      });
    } catch (error: any) {
      if (error?.status) {
        res.status(error.status).json({ error: error.code, message: error.message });
        return;
      }
      next(error);
    }
  }

  async refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const refreshToken =
        typeof req.body?.refreshToken === "string" ? req.body.refreshToken.trim() : "";
      if (!refreshToken) {
        res.status(400).json({
          error: "MISSING_REFRESH_TOKEN",
          message: "Refresh token is required.",
        });
        return;
      }

      const tokens = await authService.refresh(refreshToken);
      res.json({
        message: "Token refreshed.",
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        token: tokens.accessToken,
      });
    } catch (error: any) {
      if (error?.status) {
        res.status(error.status).json({ error: error.code, message: error.message });
        return;
      }
      next(error);
    }
  }

  async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const header = req.headers.authorization;
      const accessToken = header?.startsWith("Bearer ")
        ? header.slice("Bearer ".length).trim()
        : undefined;
      const refreshToken =
        typeof req.body?.refreshToken === "string" ? req.body.refreshToken.trim() : undefined;
      await authService.logout(accessToken, refreshToken);
      res.json({ message: "Logout successful." });
    } catch (error) {
      next(error);
    }
  }

  async deleteAccount(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      const header = req.headers.authorization;
      const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : undefined;
      await authService.deleteAccount(res.locals.user.id, password);
      if (token) {
        await authService.logout(token);
      }
      res.json({ message: "Account and associated data deleted successfully." });
    } catch (error: any) {
      if (error?.status) {
        res.status(error.status).json({ error: error.code, message: error.message });
        return;
      }
      next(error);
    }
  }

  async changePassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = changePasswordSchema.safeParse(req.body);
      if (!result.success) {
        res.status(400).json({
          error: "VALIDATION_ERROR",
          message: result.error.issues[0]?.message || "Invalid password details.",
          issues: result.error.issues,
        });
        return;
      }

      await authService.changePassword(res.locals.user.id, result.data);
      res.json({ message: "Password updated successfully." });
    } catch (error: any) {
      if (error?.status) {
        res.status(error.status).json({ error: error.code, message: error.message });
        return;
      }
      next(error);
    }
  }

  async updateProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { fullName, imageUrl } = req.body;
      const updatedUser = await authService.updateProfile(res.locals.user.id, { fullName, imageUrl });
      res.json({ message: "Profile updated successfully.", user: updatedUser });
    } catch (error: any) {
      if (error?.status) {
        res.status(error.status).json({ error: error.code, message: error.message });
        return;
      }
      next(error);
    }
  }

  async uploadAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const file = (req as any).file as Express.Multer.File | undefined;
      if (!file) {
        res.status(400).json({
          error: "MISSING_FILE",
          message: "Please choose an image file to upload.",
        });
        return;
      }
      const updatedUser = await authService.uploadAvatar(res.locals.user.id, {
        buffer: file.buffer,
        mimetype: file.mimetype,
        originalname: file.originalname,
      });
      res.json({ message: "Profile photo updated.", user: updatedUser });
    } catch (error: any) {
      if (error?.status) {
        res.status(error.status).json({ error: error.code, message: error.message });
        return;
      }
      next(error);
    }
  }

  async deleteAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const updatedUser = await authService.deleteAvatar(res.locals.user.id);
      res.json({ message: "Profile photo removed.", user: updatedUser });
    } catch (error: any) {
      if (error?.status) {
        res.status(error.status).json({ error: error.code, message: error.message });
        return;
      }
      next(error);
    }
  }

  async getUserAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = String(req.params.userId || "");
      if (!userId) {
        res.status(400).json({ error: "VALIDATION_ERROR", message: "User id is required." });
        return;
      }

      const currentUser = res.locals.user;
      if (!currentUser) {
        res.status(401).json({ error: "UNAUTHORIZED", message: "You must be logged in." });
        return;
      }

      if (currentUser.id !== userId && currentUser.role !== "ADMIN") {
        res.status(403).json({ error: "FORBIDDEN", message: "You cannot access another user's avatar." });
        return;
      }

      const avatar = await authService.getAvatarObject(userId);
      if (!avatar) {
        res.status(404).json({ error: "NOT_FOUND", message: "No profile photo found." });
        return;
      }
      res.setHeader("Content-Type", avatar.contentType);
      res.setHeader("Cache-Control", "private, no-cache");
      res.send(avatar.body);
    } catch (error) {
      next(error);
    }
  }

  async forgotPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = forgotPasswordSchema.safeParse(req.body);
      if (!result.success) {
        res.status(400).json({
          error: "VALIDATION_ERROR",
          message: result.error.issues[0]?.message || "Please enter a valid email address.",
        });
        return;
      }

      const outcome = await authService.forgotPassword(result.data.email);
      res.json(outcome);
    } catch (error: any) {
      if (error?.status) {
        res.status(error.status).json({ error: error.code, message: error.message });
        return;
      }
      next(error);
    }
  }

  async resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = resetPasswordSchema.safeParse(req.body);
      if (!result.success) {
        res.status(400).json({
          error: "VALIDATION_ERROR",
          message: result.error.issues[0]?.message || "Invalid password reset details.",
          issues: result.error.issues,
        });
        return;
      }

      await authService.resetPassword(result.data);
      res.json({ message: "Password has been successfully reset. You can now sign in with your new password." });
    } catch (error: any) {
      if (error?.status) {
        res.status(error.status).json({ error: error.code, message: error.message });
        return;
      }
      next(error);
    }
  }

  getConfig(_req: Request, res: Response): void {
    const isConfigured = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
    res.json({
      googleConfigured: isConfigured,
      googleClientId: process.env.GOOGLE_CLIENT_ID || null,
    });
  }

  googleRedirect(_req: Request, res: Response): void {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";

    if (!clientId || !clientSecret) {
      res.redirect(`${frontendUrl}/login?google_error=not_configured`);
      return;
    }

    const redirectUri = `${frontendUrl}/api/auth/google/callback`;
    const state = crypto.randomUUID();
    res.cookie("oauth_state", state, { ...cookieOptions, maxAge: 10 * 60 * 1000 });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "openid email profile",
      access_type: "offline",
      prompt: "select_account",
      state,
    });

    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  }

  async googleCallback(req: Request, res: Response, next: NextFunction): Promise<void> {
    const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
    try {
      const code = req.query.code ? String(req.query.code) : "";
      if (!code) {
        res.redirect(`${frontendUrl}/login?google_error=no_code`);
        return;
      }

      const clientId = process.env.GOOGLE_CLIENT_ID;
      const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
      if (!clientId || !clientSecret) {
        res.redirect(`${frontendUrl}/login?google_error=not_configured`);
        return;
      }

      const redirectUri = `${frontendUrl}/api/auth/google/callback`;

      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
        }),
      });

      const tokenData = (await tokenResponse.json()) as { access_token?: string };
      if (!tokenResponse.ok || !tokenData.access_token) {
        res.redirect(`${frontendUrl}/login?google_error=token_exchange_failed`);
        return;
      }

      const profileResponse = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });

      const profile = (await profileResponse.json()) as { email?: string; name?: string; given_name?: string };
      if (!profileResponse.ok || !profile.email) {
        res.redirect(`${frontendUrl}/signin?error=oauth_profile_fetch_failed`);
        return;
      }

      let auth;
      try {
        auth = await authService.handleGoogleCredential(tokenData.access_token);
      } catch {
        res.redirect(`${frontendUrl}/signin?error=oauth_failed`);
        return;
      }

      const params = new URLSearchParams({
        accessToken: auth.accessToken,
        refreshToken: auth.refreshToken,
        token: auth.accessToken,
      });
      res.redirect(`${frontendUrl}/signin?${params.toString()}`);
    } catch (error) {
      next(error);
    }
  }

  async googleDemo(_req: Request, res: Response, next: NextFunction): Promise<void> {
    if (process.env.NODE_ENV === "production") {
      res.status(404).json({
        error: "NOT_FOUND",
        message: "Google demo endpoint is disabled in production.",
      });
      return;
    }

    try {
      const { user, accessToken, refreshToken, token } = await authService.handleGoogleDemo();
      res.json({
        message: "Signed in with Google test account successfully.",
        user,
        accessToken,
        refreshToken,
        token,
      });
    } catch (error) {
      next(error);
    }
  }

  async googleCredential(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const credential = typeof req.body?.credential === "string" ? req.body.credential : "";
      if (!credential) {
        res.status(400).json({ error: "MISSING_CREDENTIAL", message: "Google credential token is required." });
        return;
      }

      const { user, accessToken, refreshToken, token } =
        await authService.handleGoogleCredential(credential);
      res.json({
        message: "Signed in with Google successfully.",
        user,
        accessToken,
        refreshToken,
        token,
      });
    } catch (error: any) {
      if (error?.status) {
        res.status(error.status).json({ error: error.code, message: error.message });
        return;
      }
      next(error);
    }
  }
}

export const authController = new AuthController();

