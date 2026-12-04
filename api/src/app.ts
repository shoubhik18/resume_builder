import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";

import { env } from "@/config/env";
import { sqlClient } from "@/db";
import { generalRateLimit } from "@/middlewares/rate-limit";
import { httpLogger } from "@/middlewares/logger";
import apiRoutes from "@/routes";

export const app = express();
app.set("trust proxy", 1);

app.use(httpLogger);
app.use(helmet());

app.use(
  cors({
    origin: env.frontendUrl,
    credentials: true,
  })
);
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));
app.use(cookieParser());

// Liveness probe
app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok", uptime: process.uptime() });
});

// Readiness probe
app.get("/ready", async (_req, res) => {
  try {
    await sqlClient`SELECT 1`;
    res.status(200).json({ status: "ready", database: "connected" });
  } catch (error) {
    res.status(503).json({
      status: "unready",
      database: "disconnected",
      error: error instanceof Error ? error.message : "Database connection failed",
    });
  }
});

app.use("/api", generalRateLimit);
app.use("/api", apiRoutes);

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  void _next;
  console.error("API error:", error);
  if (error instanceof Error && (error.name === "MulterError" || error.message === "Only PDF files are supported.")) {
    res.status(400).json({ error: "INVALID_FILE", message: error.message });
    return;
  }
  res.status(500).json({ error: "INTERNAL_SERVER_ERROR", message: "Something went wrong. Please try again." });
});
