/**
 * ExternalCourseRoutes.js
 * Public student-facing read routes for the external course cache.
 * No authentication required so students can browse without logging in.
 */

const express = require("express");
const router = express.Router();
const ExternalCourseController = require("../Controller/ExternalCourseController");

const { checkFlag } = require("../Middleware/featureFlagMiddleware");

// GET /api/v1/courses/external — public read of cached Udemy + Coursera courses
router.get("/external", checkFlag("EXTERNAL_COURSES"), ExternalCourseController.getCachedCourses);

module.exports = router;
