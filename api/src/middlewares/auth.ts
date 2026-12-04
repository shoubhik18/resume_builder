import type { RequestHandler } from "express";

import { getCurrentUserFromToken } from "@/services/auth";

function readAccessToken(req: { headers: { authorization?: string } }) {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) return header.slice("Bearer ".length).trim();
  return undefined;
}

export const requireAuth: RequestHandler = async (req, res, next) => {
  try {
    const user = await getCurrentUserFromToken(readAccessToken(req));

    if (!user) {
      res.status(401).json({
        error: "UNAUTHORIZED",
        message: "You must be logged in.",
      });
      return;
    }

    res.locals.user = user;
    next();
  } catch (error) {
    next(error);
  }
};

export const optionalAuth: RequestHandler = async (req, res, next) => {
  try {
    const token = readAccessToken(req);
    if (token) {
      const user = await getCurrentUserFromToken(token);
      if (user) {
        res.locals.user = user;
      }
    }
    next();
  } catch (error) {
    next();
  }
};

export const requireAdmin: RequestHandler = async (req, res, next) => {
  try {
    const user = await getCurrentUserFromToken(readAccessToken(req));
    if (!user) {
      res.status(401).json({
        error: "UNAUTHORIZED",
        message: "You must be logged in as an administrator.",
      });
      return;
    }

    const role = (user as any).role || "USER";
    if (role !== "ADMIN") {
      res.status(403).json({
        error: "FORBIDDEN",
        message: "Administrative privileges are required for this action.",
      });
      return;
    }

    res.locals.user = user;
    next();
  } catch (error) {
    next(error);
  }
};