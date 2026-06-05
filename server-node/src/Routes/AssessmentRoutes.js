const express = require("express");
const router = express.Router();
const AssessmentLabController = require("../Controller/AssessmentLabController");
const { verifyToken } = require("../Middleware/authMiddleware");

// Protect both endpoints — student must be logged in
router.use(verifyToken);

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

module.exports = router;
