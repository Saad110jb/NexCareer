const express = require("express");
const router = express.Router();
const AdminController = require("../Controller/AdminController");
const { verifyToken } = require("../Middleware/authMiddleware");
const { authorizeRoles } = require("../Middleware/roleMiddleware");
const upload = require("../Middleware/uploadMiddleware");
const { validateUniversityEmail } = require("../Middleware/domainMiddleware");
/**
 * ==========================================
 * DEPARTMENTAL ADMIN ROUTES
 * ==========================================
 */

// --- 1. Course Management ---

// UC-10: Create Course
router.post(
  "/courses",
  verifyToken,
  authorizeRoles(["ADMIN"]),
  upload.single("syllabus"), // Ensure key name 'syllabus' is used in Postman
  AdminController.addCourse
);

// UC-10: Update Course
router.put(
  "/courses/:courseId",
  verifyToken,
  authorizeRoles(["ADMIN"]),
  AdminController.updateCourse
);

// UC-10: Delete Course
router.delete(
  "/courses/:courseId",
  verifyToken,
  authorizeRoles(["ADMIN"]),
  AdminController.deleteCourse
);

// --- 2. Access Management ---

// UC-17: Bulk Whitelist
router.post(
  "/whitelist/bulk",
  verifyToken,
  authorizeRoles(["ADMIN"]),
  upload.single("file"), // Ensure key name 'file' is used in Postman
  validateUniversityEmail,
  AdminController.bulkWhitelist
);

// UC-17: Revoke Access
router.delete(
  "/users/revoke/:userId",
  verifyToken,
  authorizeRoles(["ADMIN"]),
  AdminController.removeAuthorizedUser
);

// --- 3. Analytics ---

router.get(
  "/stats",
  verifyToken,
  authorizeRoles(["ADMIN"]),
  AdminController.getDepartmentStats
);

module.exports = router;