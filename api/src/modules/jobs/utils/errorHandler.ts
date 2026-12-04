import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

import { ApiError } from "./apiError.js";

const CODES: Record<number, string> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  503: "SERVICE_UNAVAILABLE",
};

/**
 * Turns ApiError and validation errors into GetHired's { error, message }
 * responses. Anything else goes on to the app's global error handler (500).
 */
export const jobsErrorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (error instanceof ApiError) {
    res.status(error.statusCode).json({
      error: error.code ?? CODES[error.statusCode] ?? "ERROR",
      message: error.message,
    });
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      error: "VALIDATION_ERROR",
      message: error.issues[0]?.message ?? "The request is not valid.",
    });
    return;
  }

  next(error);
};
