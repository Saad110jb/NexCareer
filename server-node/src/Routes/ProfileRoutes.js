const express = require("express");
const router = express.Router();
const multer = require("multer");
const ProfileController = require("../Controller/ProfileController");
const { protect } = require("../Middleware/protectMiddleware");

// Configure in-memory upload storage for processing transcripts without writing to disk
const storage = multer.memoryStorage();
const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 } // limit file size to 5MB
});

// GET /api/profile - Fetch the logged-in user's profile
router.get("/", protect, ProfileController.getProfile);

// GET /api/profile/suggest-skills - Autocomplete skills using AI expansion
router.get("/suggest-skills", protect, ProfileController.suggestSkills);

// GET /api/profile/notification-settings - Get user's notification preferences
router.get("/notification-settings", protect, ProfileController.getNotificationSettings);

// PUT /api/profile/notification-settings - Update user's notification preferences
router.put("/notification-settings", protect, ProfileController.updateNotificationSettings);

// PUT /api/profile - Create or update profile with optional transcript file upload
router.put("/", protect, upload.single("transcript"), ProfileController.updateProfile);

module.exports = router;
