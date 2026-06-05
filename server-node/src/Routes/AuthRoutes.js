const express = require("express");
const router = express.Router();
const AuthController = require("../Controller/AuthController");

// POST /api/auth/register - Register a new user (student by default)
router.post("/register", AuthController.register);

// POST /api/auth/login - Authenticate credentials and get token
router.post("/login", AuthController.login);

module.exports = router;
