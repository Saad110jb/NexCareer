const jwt = require("jsonwebtoken");
const User = require("../models/User");

/**
 * Reusable middleware to verify JWT from Authorization header 
 * and attach the authenticated user to the request object.
 */
const protect = async (req, res, next) => {
  let token;

  // Check if Authorization header exists and has the correct format
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    try {
      // Extract the token
      token = req.headers.authorization.split(" ")[1];

      // Verify and decode JWT token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // Check key rotation status
      const configService = require("../services/configService");
      const currentSaltVersion = await configService.getSaltVersion();
      const tokenSalt = decoded.saltVersion || 1;
      if (tokenSalt !== currentSaltVersion) {
        return res.status(401).json({ message: "Session invalidated by security key rotation. Please log in again." });
      }

      // Fetch user from DB and attach to req.user (excluding passwordHash for safety)
      req.user = await User.findById(decoded.id).select("-passwordHash");

      if (!req.user) {
        return res.status(401).json({ message: "Not authorized, user not found" });
      }

      next();
    } catch (error) {
      console.error("JWT verification failed:", error.message);
      return res.status(401).json({ message: "Not authorized, session token failed" });
    }
  }

  if (!token) {
    return res.status(401).json({ message: "Not authorized, no token provided" });
  }
};

module.exports = { protect };
