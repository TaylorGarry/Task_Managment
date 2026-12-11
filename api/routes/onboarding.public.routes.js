import express from "express";
import multer from "multer";
import {
  verifyOnboardingToken,
  uploadOnboardingAsset,
  submitOnboardingDocuments,
} from "../Controllers/onboardingPublic.controller.js";

const router = express.Router();

const onboardingUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (req, file, cb) => {
    const allowed = ["application/pdf", "image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (!allowed.includes(file.mimetype)) {
      return cb(new Error("Only PDF/JPEG/PNG/WEBP files are allowed"));
    }
    cb(null, true);
  },
});

// Public (token-gated) — no login
router.get("/onboarding/application/verify", verifyOnboardingToken);
router.post("/onboarding/application/upload-asset", onboardingUpload.single("file"), uploadOnboardingAsset);
router.post("/onboarding/application/submit", submitOnboardingDocuments);

export default router;