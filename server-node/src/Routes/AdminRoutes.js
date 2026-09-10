const express = require("express");
const router = express.Router();
const AdminController = require("../Controller/AdminController");
const { verifyToken, adminOnly, headAdminOnly } = require("../Middleware/authMiddleware");
const { authorizeRoles, checkPermission } = require("../Middleware/roleMiddleware");
const upload = require("../Middleware/uploadMiddleware");
const { validateUniversityEmail } = require("../Middleware/domainMiddleware");
/**
 * ==========================================
 * DEPARTMENTAL ADMIN ROUTES
 * ==========================================
 */

// --- 1. Course Management ---

// List Courses
router.get(
  "/courses",
  verifyToken,
  AdminController.getCourses
);

// UC-10: Create Course
router.post(
  "/courses",
  verifyToken,
  authorizeRoles(["ADMIN"]),
  checkPermission("canManageCourses"),
  upload.single("syllabus"), // Ensure key name 'syllabus' is used in Postman
  AdminController.addCourse
);

// UC-10: Update Course
router.put(
  "/courses/:courseId",
  verifyToken,
  authorizeRoles(["ADMIN"]),
  checkPermission("canManageCourses"),
  upload.single("syllabus"), // Support syllabus re-upload/update
  AdminController.updateCourse
);

// UC-10: Delete Course
router.delete(
  "/courses/:courseId",
  verifyToken,
  authorizeRoles(["ADMIN"]),
  checkPermission("canManageCourses"),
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

// --- 4. Domain & Tag Management ---

// Domains
router.get(
  "/domains",
  verifyToken,
  AdminController.getDomains
);

router.post(
  "/domains",
  verifyToken,
  authorizeRoles(["ADMIN"]),
  AdminController.addDomain
);

router.put(
  "/domains/:domainId",
  verifyToken,
  authorizeRoles(["ADMIN"]),
  AdminController.updateDomain
);

router.delete(
  "/domains/:domainId",
  verifyToken,
  authorizeRoles(["ADMIN"]),
  AdminController.deleteDomain
);

// Tags
router.get(
  "/tags",
  verifyToken,
  AdminController.getTags
);

router.post(
  "/tags",
  verifyToken,
  authorizeRoles(["ADMIN"]),
  AdminController.addTag
);

router.put(
  "/tags/:tagId",
  verifyToken,
  authorizeRoles(["ADMIN"]),
  AdminController.updateTag
);

router.delete(
  "/tags/:tagId",
  verifyToken,
  authorizeRoles(["ADMIN"]),
  AdminController.deleteTag
);

// Tag Pool Sync
router.get(
  "/tags/pool",
  verifyToken,
  AdminController.getTagPool
);

// --- 5. User Directory & Onboarding Management (UC-17) ---
router.get(
  "/users/active",
  verifyToken,
  adminOnly,
  AdminController.getActiveUsers
);

router.get(
  "/users/pending",
  verifyToken,
  adminOnly,
  AdminController.getPendingUsers
);

router.post(
  "/users/create",
  verifyToken,
  adminOnly,
  AdminController.createProvisionedUser
);

router.post(
  "/users/bulk-import",
  verifyToken,
  adminOnly,
  upload.single("file"),
  AdminController.bulkImportUsers
);

router.put(
  "/users/approve/:id",
  verifyToken,
  adminOnly,
  AdminController.approveUser
);

router.delete(
  "/users/reject/:id",
  verifyToken,
  adminOnly,
  AdminController.deleteUser
);

router.delete(
  "/users/:id",
  verifyToken,
  adminOnly,
  AdminController.deleteUser
);

router.put(
  "/users/:id",
  verifyToken,
  adminOnly,
  AdminController.updateUser
);

// --- Enrollment & Capacity System ---
router.post(
  "/enroll",
  verifyToken,
  AdminController.requestEnrollment
);

router.post(
  "/withdraw",
  verifyToken,
  AdminController.withdrawEnrollment
);

router.get(
  "/enrollment-analytics",
  verifyToken,
  AdminController.getEnrollmentAnalytics
);

router.put(
  "/courses/:courseId/capacity",
  verifyToken,
  headAdminOnly,
  AdminController.updateCourseCapacity
);

// --- Policy Governance Routes ---
router.get(
  "/policy",
  verifyToken,
  AdminController.getPolicy
);

router.put(
  "/policy",
  verifyToken,
  headAdminOnly,
  AdminController.updatePolicy
);

module.exports = router;