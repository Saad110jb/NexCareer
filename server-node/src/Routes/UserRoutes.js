const express = require("express");
const router = express.Router();
const UserController = require("../Controller/UserController");
const { verifyToken } = require("../Middleware/authMiddleware");
const { authorizeRoles } = require("../Middleware/roleMiddleware");

/**
 * Public Routes
 * These endpoints are accessible without authentication.
 */
// Main entry point for all users (Student, Admin, Counselor, Super Admin) [cite: 417, 507]
router.post("/login", UserController.login);

/**
 * Protected Common Routes
 * Accessible by any authenticated user regardless of their role.
 */
// Fetches personalized profile data for the logged-in user [cite: 177, 495]
router.get(
  "/profile", 
  verifyToken, 
  UserController.getProfile
);

/**
 * Role-Specific Route Examples
 * These ensure strict dashboard isolation as required by the SRS[cite: 417, 497].
 */

// Example of a route restricted to Students only [cite: 417, 422]
router.get(
  "/student-data",
  verifyToken,
  authorizeRoles(["STUDENT"]),
  (req, res) => res.json({ message: "Welcome to the Student Portal" })
);

// Example of a route restricted to Admins and Super Admins [cite: 417, 419]
router.get(
  "/admin-data",
  verifyToken,
  authorizeRoles(["ADMIN", "SUPER_ADMIN"]),
  (req, res) => res.json({ message: "Accessing Administrative Data" })
);

module.exports = router;