import rateLimit from "express-rate-limit";

const windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS ?? 60_000);
const generalMax = Number(process.env.RATE_LIMIT_GENERAL_MAX ?? 100);
const authWindowMs = Number(process.env.RATE_LIMIT_AUTH_WINDOW_MS ?? 15 * 60_000);
const authMax = Number(process.env.RATE_LIMIT_AUTH_MAX ?? (process.env.NODE_ENV === "production" ? 15 : 100));

const uploadWindowMs = Number(process.env.RATE_LIMIT_UPLOAD_WINDOW_MS ?? 15 * 60_000); // 15 mins
const uploadMax = Number(process.env.RATE_LIMIT_UPLOAD_MAX ?? (process.env.NODE_ENV === "production" ? 20 : 100));

const aiWindowMs = Number(process.env.RATE_LIMIT_AI_WINDOW_MS ?? 60_000); // 1 min
const aiMax = Number(process.env.RATE_LIMIT_AI_MAX ?? (process.env.NODE_ENV === "production" ? 30 : 100));

const responseBody = {
  error: "RATE_LIMIT_EXCEEDED",
  message: "Too many requests. Please try again later.",
};

export const generalRateLimit = rateLimit({
  windowMs,
  limit: generalMax,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === "test",
  validate: { xForwardedForHeader: true },
  handler: (_req, res) => {
    res.status(429).json({ ...responseBody, retryAfter: Math.ceil(windowMs / 1000) });
  },
});

export const authRateLimit = rateLimit({
  windowMs: authWindowMs,
  limit: authMax,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === "test",
  skipSuccessfulRequests: true,
  validate: { xForwardedForHeader: true },
  handler: (_req, res) => {
    res.status(429).json({ ...responseBody, retryAfter: Math.ceil(authWindowMs / 1000) });
  },
});

export const uploadRateLimit = rateLimit({
  windowMs: uploadWindowMs,
  limit: uploadMax,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === "test",
  validate: { xForwardedForHeader: true },
  handler: (_req, res) => {
    res.status(429).json({
      error: "UPLOAD_RATE_LIMIT_EXCEEDED",
      message: "Too many uploads. Please wait before uploading more resumes.",
      retryAfter: Math.ceil(uploadWindowMs / 1000),
    });
  },
});

export const aiRateLimit = rateLimit({
  windowMs: aiWindowMs,
  limit: aiMax,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === "test",
  validate: { xForwardedForHeader: true },
  handler: (_req, res) => {
    res.status(429).json({
      error: "AI_RATE_LIMIT_EXCEEDED",
      message: "AI request quota exceeded for this interval. Please try again shortly.",
      retryAfter: Math.ceil(aiWindowMs / 1000),
    });
  },
});
