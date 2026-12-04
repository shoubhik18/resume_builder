import { describe, it, expect, vi, beforeEach } from "vitest";
import { AuthService } from "./auth.service";
import * as mailer from "@/services/mailer";
import { db } from "@/db";

vi.mock("@/services/mailer", () => ({
  sendPasswordResetEmail: vi.fn(),
}));

vi.mock("@/db", () => {
  const whereFn = vi.fn().mockResolvedValue([]);
  const setFn = vi.fn().mockReturnValue({ where: whereFn });
  const updateFn = vi.fn().mockReturnValue({ set: setFn });
  const limitFn = vi.fn();
  const selectWhereFn = vi.fn().mockReturnValue({ limit: limitFn });
  const fromFn = vi.fn().mockReturnValue({ where: selectWhereFn });
  const selectFn = vi.fn().mockReturnValue({ from: fromFn });

  return {
    db: {
      select: selectFn,
      update: updateFn,
      _mocks: { setFn, whereFn, limitFn, selectWhereFn, fromFn, selectFn },
    },
  };
});

describe("AuthService.forgotPassword", () => {
  let authService: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    authService = new AuthService();
  });

  it("returns generic success message when user account does not exist (anti-enumeration)", async () => {
    const { _mocks } = db as any;
    _mocks.limitFn.mockResolvedValueOnce([]); // no user found

    const result = await authService.forgotPassword("nonexistent@example.com");

    expect(result.message).toBe("If an account exists with that email, a password reset link has been dispatched.");
    expect(mailer.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it("invalidates token in DB, logs failure safely, and returns 503 SERVICE_UNAVAILABLE on mailer hard failure", async () => {
    const { _mocks } = db as any;
    const testAccount = {
      id: "usr_123",
      email: "user@example.com",
      fullName: "Test User",
    };
    _mocks.limitFn.mockResolvedValueOnce([testAccount]);

    const mailError = new Error("SMTP connection timed out");
    vi.mocked(mailer.sendPasswordResetEmail).mockRejectedValueOnce(mailError);

    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(authService.forgotPassword("user@example.com")).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
      status: 503,
      message: "Unable to process password reset request at this time. Please try again later.",
    });

    // Verify token was invalidated in the DB
    expect(_mocks.setFn).toHaveBeenCalledWith({
      resetPasswordToken: null,
      resetPasswordExpires: null,
    });

    // Verify error was logged without exposing secret tokens or email body
    expect(consoleErrorSpy).toHaveBeenCalled();
    const loggedErrorArgs = consoleErrorSpy.mock.calls[0];
    const loggedText = loggedErrorArgs.join(" ");
    expect(loggedText).not.toContain("resetToken=");
    expect(loggedText).toContain("SMTP connection timed out");

    consoleErrorSpy.mockRestore();
  });
});
