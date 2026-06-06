const express = require("express");
const router = express.Router();
const AuthController = require("../Controller/AuthController");
const { verifyToken } = require("../Middleware/authMiddleware");

// POST /api/auth/register - Register a new user (student by default)
router.post("/register", AuthController.register);

// POST /api/v1/auth/signup - Public self-signup with pending status
router.post("/signup", AuthController.signup);

// POST /api/auth/login - Authenticate credentials and get token
router.post("/login", AuthController.login);

// GET /api/auth/me - Return the current user's profile (role, isHeadAdmin, etc.)
router.get("/me", verifyToken, AuthController.getMe);

module.exports = router;
