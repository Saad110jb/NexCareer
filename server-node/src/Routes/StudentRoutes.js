const express = require("express");
const router = express.Router();
const StudentController = require("../Controller/StudentController");

// Global Middlewares
const { verifyToken } = require("../Middleware/authMiddleware");
const { authorizeStudent } = require("../Middleware/roleMiddleware");
const upload = require("../Middleware/uploadMiddleware");
const { checkFlag } = require("../Middleware/featureFlagMiddleware");

/**
 * All routes are protected by JWT and Student Role Authorization
 */
router.use(verifyToken, authorizeStudent);

// ==========================================
// 1. Profile & Onboarding
// ==========================================

// Complete Profile (Handles initial setup and avatar upload)
router.post(
  "/profile/setup", 
  upload.single("avatar"), 
  StudentController.createFullProfile
);

// Upload Transcript (UC-01 Hook for Phase 2 AI)
router.post(
  "/profile/transcript", 
  upload.single("transcript"), 
  StudentController.uploadTranscript
);

// ==========================================
// 2. Intelligence Hub (Market & Gaps)
// ==========================================

// Trigger Skill Gap Analysis (SRS 3.2.6)
router.get("/intelligence/skill-gap", StudentController.generateSkillGapReport);

// Trigger XGBoost Career Path Prediction (UC-03)
router.post("/intelligence/predict-career", StudentController.predictCareerPaths);

// Sync/Refresh Recommendations (UC-03)
router.get("/intelligence/sync-recommendations", StudentController.refreshRecommendations);

// ==========================================
// 3. Assessments & Quizzes
// ==========================================

// Get Quizzes matching gaps (SRS 3.2.8)
router.get("/assessments/gap-quizzes", checkFlag("ASSESSMENT_LAB"), StudentController.getGapAssessments);

// Submit Quiz Results (UC-06)
router.post("/assessments/submit", checkFlag("ASSESSMENT_LAB"), StudentController.submitQuiz);

// ==========================================
// 4. Student Dashboard
// ==========================================

// Get Full Dashboard Snapshot (SRS 3.2.9)
router.get("/dashboard", StudentController.getDashboard);

module.exports = router;