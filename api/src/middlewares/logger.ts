import { randomUUID } from "crypto";
import type { Request, Response } from "express";
import pino from "pino";
import pinoHttp from "pino-http";

const nodeEnv = process.env.NODE_ENV ?? "development";
const isDev = nodeEnv === "development";
const isTest = nodeEnv === "test";

export const logger = pino({
  level: isTest ? "silent" : process.env.LOG_LEVEL || (nodeEnv === "production" ? "info" : "debug"),
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "req.headers['x-api-key']",
      "req.headers['x-goog-api-key']",
      "req.body.password",
      "req.body.confirmPassword",
      "req.body.currentPassword",
      "req.body.newPassword",
      "req.body.confirmNewPassword",
      "req.body.token",
      "req.body.refreshToken",
      "res.headers['set-cookie']",
    ],
    remove: true,
  },
});

const EXPECTED_CLIENT_STATUSES = new Set([401, 403, 404, 409]);
const fullUrl = (req: { originalUrl?: string; url?: string }) => req.originalUrl ?? req.url ?? "";

export const httpLogger = pinoHttp({
  logger,
  quietReqLogger: true,
  serializers: {
    req: (req) => ({
      method: req.method,
      url: req.url,
    }),
    res: (res) => ({
      statusCode: res.statusCode,
    }),
  },
  genReqId: (req: Request, res: Response) => {
    const existing = req.headers["x-request-id"];
    const id = (Array.isArray(existing) ? existing[0] : existing) || randomUUID();
    res.setHeader("x-request-id", id);
    return id;
  },
  customLogLevel: (_req, res, err) => {
    if (res.statusCode >= 500 || err) return "error";
    // Signed out, forbidden, not found, and "run the ATS check first" are normal answers, not problems.
    if (isDev && EXPECTED_CLIENT_STATUSES.has(res.statusCode)) return "silent";
    if (res.statusCode >= 400) return "warn";
    if (res.statusCode === 304 || (isDev && res.statusCode < 400)) return "silent";
    return "info";
  },
  customSuccessMessage: (req, res, responseTime) => {
    const ms = typeof responseTime === "number" ? ` ${responseTime}ms` : "";
    return `${req.method} ${fullUrl(req)} ${res.statusCode}${ms}`;
  },
  customSuccessObject: (_req, res, val) => ({
    responseTime: val.responseTime,
    statusCode: res.statusCode,
  }),
  customErrorMessage: (req, res, err) => {
    return `${req.method} ${fullUrl(req)} ${res.statusCode} - ${err.message}`;
  },
  autoLogging: {
    ignore: (req) => {
      const url = req.url ?? "";
      if (url === "/health" || url.startsWith("/health?")) return true;
      return false;
    },
  },
});
