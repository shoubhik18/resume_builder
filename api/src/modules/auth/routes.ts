import { Router } from "express";
import multer from "multer";

import { optionalAuth, requireAuth } from "@/middlewares/auth";
import { authRateLimit } from "@/middlewares/rate-limit";
import { authController } from "./auth.controller";

const router = Router();

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    const mime = (file.mimetype || "").toLowerCase();
    const allowed = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"];
    if (!allowed.includes(mime)) {
      callback(new Error("Only JPEG, PNG, WEBP, or GIF images are allowed."));
      return;
    }
    callback(null, true);
  },
});

router.get("/session", optionalAuth, (req, res) => authController.getSession(req, res));
router.delete("/account", requireAuth, (req, res, next) => authController.deleteAccount(req, res, next));
router.post("/signup", authRateLimit, (req, res, next) => authController.signup(req, res, next));
router.post("/login", authRateLimit, (req, res, next) => authController.login(req, res, next));
router.post("/refresh", authRateLimit, (req, res, next) => authController.refresh(req, res, next));
router.post("/forgot-password", authRateLimit, (req, res, next) => authController.forgotPassword(req, res, next));
router.post("/reset-password", authRateLimit, (req, res, next) => authController.resetPassword(req, res, next));
router.post("/change-password", requireAuth, (req, res, next) => authController.changePassword(req, res, next));
router.put("/profile", requireAuth, (req, res, next) => authController.updateProfile(req, res, next));
router.post(
  "/profile/avatar",
  requireAuth,
  (req, res, next) => {
    avatarUpload.single("file")(req, res, (err) => {
      if (err) {
        res.status(400).json({
          error: "INVALID_IMAGE",
          message: err.message || "Invalid image upload.",
        });
        return;
      }
      next();
    });
  },
  (req, res, next) => authController.uploadAvatar(req, res, next)
);
router.delete("/profile/avatar", requireAuth, (req, res, next) => authController.deleteAvatar(req, res, next));
router.get("/users/:userId/avatar", requireAuth, (req, res, next) => authController.getUserAvatar(req, res, next));
router.post("/logout", (req, res, next) => authController.logout(req, res, next));

// Google OAuth Integration & Demo (Commented out as requested - no OAuth needed for now)
// router.get("/config", (req, res) => authController.getConfig(req, res));
// router.get("/google", (req, res) => authController.googleRedirect(req, res));
// router.get("/google/callback", (req, res, next) => authController.googleCallback(req, res, next));
// router.post("/google/demo", (req, res, next) => authController.googleDemo(req, res, next));
// router.post("/google/credential", (req, res, next) => authController.googleCredential(req, res, next));

export default router;
