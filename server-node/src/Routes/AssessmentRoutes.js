const express = require("express");
const router = express.Router();
const AssessmentLabController = require("../Controller/AssessmentLabController");
const { verifyToken } = require("../Middleware/authMiddleware");
const { checkFlag } = require("../Middleware/featureFlagMiddleware");

// Protect both endpoints — student must be logged in and ASSESSMENT_LAB must be enabled
router.use(verifyToken, checkFlag("ASSESSMENT_LAB"));

/**
 * POST /api/assessment/generate
 * Body: { tags: string[] }
 * Returns a fresh Gemini-generated 4-5 line Python code challenge.
 */
router.post("/generate", AssessmentLabController.generate);

/**
 * POST /api/assessment/evaluate
 * Body: { _challengeToken: string, code: string }
 * Returns grading result: score, console output, feedback, skill adjustments.
 */
router.post("/evaluate", AssessmentLabController.evaluate);

/**
 * POST /api/assessment/chat
 * Body: { message: string, careerGoal?: string, skillGaps?: string[] }
 * Queries the LoRA fine-tuned chat model on python server.
 */
router.post("/chat", AssessmentLabController.chat);

module.exports = router;
