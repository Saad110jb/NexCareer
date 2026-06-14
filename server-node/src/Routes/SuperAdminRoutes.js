const express = require("express");
const router = express.Router();
const SuperAdminController = require("../Controller/SuperAdminController");
const AdminController = require("../Controller/AdminController");
const ExternalCourseController = require("../Controller/ExternalCourseController");
const { verifyToken, superadminOnly, adminOnly } = require("../Middleware/authMiddleware");
const { isSuperAdmin } = require("../Middleware/roleMiddleware");
const { validateUniversityEmail } = require("../Middleware/domainMiddleware");
const { checkFlag } = require("../Middleware/featureFlagMiddleware");

// --- Super Admin Authentication (domain bypass) ---
router.post("/register", SuperAdminController.register);
router.post("/login", SuperAdminController.login);

// --- Global System Overview (3.2.14) ---
router.get("/overview", verifyToken, isSuperAdmin, SuperAdminController.getSystemOverview);

// --- Institutional Whitelisting (UC-17) ---
router.post("/whitelist", verifyToken, isSuperAdmin, validateUniversityEmail, SuperAdminController.whitelistEmails);

// --- Department Admin Management ---
router.post("/add-admin", verifyToken, isSuperAdmin, SuperAdminController.addAdmin);

// --- Dedicated Head Admin Provisioning (UC-17) ---
router.post("/head-admin/create", verifyToken, superadminOnly, AdminController.createHeadAdmin);

// --- Global Broadcast (3.1) ---
router.post("/broadcast", verifyToken, isSuperAdmin, SuperAdminController.sendGlobalBroadcast);

// --- Scraper Configuration (UC-13) ---
router.put("/scraper-config", verifyToken, isSuperAdmin, SuperAdminController.updateScraperConfig);

// --- Security: Unlock User Account ---
router.put("/unlock-user/:userId", verifyToken, isSuperAdmin, SuperAdminController.unlockUserAccount);

// --- External Course Cache (UC-13 / Task 3) ---
// POST: Super Admin triggers a keyword-based sync pull from Udemy + Coursera
router.post("/external-courses/sync", verifyToken, superadminOnly, checkFlag("EXTERNAL_COURSES"), ExternalCourseController.triggerSync);
// POST: Super Admin manually registers a custom external course to the cache database
router.post("/external-courses/manual", verifyToken, superadminOnly, checkFlag("EXTERNAL_COURSES"), ExternalCourseController.addManualCourse);
// GET: Paginated read of the cached external courses (admin console)
router.get("/external-courses", verifyToken, superadminOnly, checkFlag("EXTERNAL_COURSES"), ExternalCourseController.getCachedCourses);

// --- Scraper & Scheduler Controls (UC-13 / Task 4) ---
// Update automatic cron job expression dynamically
router.post("/scraper/schedule", verifyToken, superadminOnly, SuperAdminController.updateScraperSchedule);
// Bypass cron — execute an immediate full data harvest
router.post("/scraper/run-now",  verifyToken, superadminOnly, SuperAdminController.runScraperNow);
// Trigger BERT skill-matching model retraining cycle
router.post("/model/retrain",    verifyToken, superadminOnly, SuperAdminController.retrainModel);
// Dashboard status feed: scraper state + scheduler config + model state + logs
router.get("/scraper/status",    verifyToken, superadminOnly, SuperAdminController.getScraperStatus);

// Audit Logging: retrieval endpoint
router.get("/audit-logs", verifyToken, adminOnly, SuperAdminController.getAuditLogs);

// System Feature Flags
router.get("/system/flags", verifyToken, superadminOnly, SuperAdminController.getSystemFlags);
router.put("/system/flags", verifyToken, superadminOnly, SuperAdminController.updateSystemFlags);

// Security Keys Rotation & Locked User Management
router.post("/security/rotate-keys", verifyToken, superadminOnly, SuperAdminController.rotateKeys);
router.get("/security/locked-users", verifyToken, superadminOnly, SuperAdminController.getLockedUsers);
router.get("/security/head-admins", verifyToken, superadminOnly, SuperAdminController.getHeadAdmins);
router.delete("/security/head-admins/:id", verifyToken, superadminOnly, SuperAdminController.deleteHeadAdmin);
router.get("/security/pending-admins", verifyToken, superadminOnly, SuperAdminController.getPendingAdmins);
router.put("/security/approve-admin/:id", verifyToken, superadminOnly, SuperAdminController.approveAdmin);
router.delete("/security/reject-admin/:id", verifyToken, superadminOnly, SuperAdminController.rejectAdmin);

module.exports = router;