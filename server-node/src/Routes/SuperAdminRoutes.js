const express = require("express");
const router = express.Router();
const SuperAdminController = require("../Controller/SuperAdminController");
const { verifyToken } = require("../Middleware/authMiddleware");
const { isSuperAdmin } = require("../Middleware/roleMiddleware");
const { validateUniversityEmail } = require("../Middleware/domainMiddleware");

// --- Global System Overview (3.2.14) ---
router.get("/overview", verifyToken, isSuperAdmin, SuperAdminController.getSystemOverview);

// --- Institutional Whitelisting (UC-17) ---
router.post("/whitelist", verifyToken, isSuperAdmin, validateUniversityEmail, SuperAdminController.whitelistEmails);

// --- Department Admin Management ---
router.post("/add-admin", verifyToken, isSuperAdmin, SuperAdminController.addAdmin);

// --- Global Broadcast (3.1) ---
router.post("/broadcast", verifyToken, isSuperAdmin, SuperAdminController.sendGlobalBroadcast);

// --- Scraper Configuration (UC-13) ---
router.put("/scraper-config", verifyToken, isSuperAdmin, SuperAdminController.updateScraperConfig);

// --- Security: Unlock User Account ---
router.put("/unlock-user/:userId", verifyToken, isSuperAdmin, SuperAdminController.unlockUserAccount);

module.exports = router;