const jwt = require("jsonwebtoken");

/**
 * Verifies the JWT and attaches user ID, role, and isHeadAdmin from DB to the request.
 */
const protect = async (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res.status(403).json({ message: "Access denied. No token provided." });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Check key rotation status
    const configService = require("../services/configService");
    const currentSaltVersion = await configService.getSaltVersion();
    const tokenSalt = decoded.saltVersion || 1;
    if (tokenSalt !== currentSaltVersion) {
      return res.status(401).json({ message: "Session invalidated by security key rotation. Please log in again." });
    }

    const User = require("../models/User");
    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({ message: "User not found." });
    }

    req.user = {
      _id: user._id,
      id: user._id,
      role: user.role,
      isHeadAdmin: user.isHeadAdmin || false,
      isApproved: user.isApproved
    };
    next();
  } catch (err) {
    return res.status(401).json({ message: "Invalid or expired session token." });
  }
};

const verifyToken = protect;

/**
 * Passes standard admins, head admins, and superadmins.
 */
const adminOnly = (req, res, next) => {
  if (!req.user || (req.user.role !== "ADMIN" && req.user.role !== "SUPER_ADMIN" && req.user.role !== "superadmin")) {
    return res.status(403).json({ message: "Forbidden: Admin access required." });
  }
  next();
};

/**
 * Passes only accounts where role === 'ADMIN' && isHeadAdmin === true.
 */
const headAdminOnly = (req, res, next) => {
  if (!req.user || req.user.role !== "ADMIN" || req.user.isHeadAdmin !== true) {
    return res.status(403).json({ message: "Forbidden: Head Admin access required." });
  }
  next();
};

/**
 * Passes only system root/superadmin credentials.
 */
const superadminOnly = (req, res, next) => {
  if (!req.user || (req.user.role !== "SUPER_ADMIN" && req.user.role !== "superadmin")) {
    return res.status(403).json({ message: "Forbidden: Superadmin access required." });
  }
  next();
};

module.exports = {
  protect,
  verifyToken,
  adminOnly,
  headAdminOnly,
  superadminOnly
};