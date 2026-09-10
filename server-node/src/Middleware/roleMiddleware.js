// roleMiddleware.js

const authorizeRoles = (allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden: Access Denied" });
    }
    next();
  };
};

const isSuperAdmin = (req, res, next) => {
  if (!req.user || (req.user.role !== "SUPER_ADMIN" && req.user.role !== "superadmin")) {
    return res.status(403).json({ message: "Forbidden: Super Admin only" });
  }
  next();
};

const authorizeStudent = (req, res, next) => {
  if (req.user && req.user.role === "STUDENT") next();
  else res.status(403).json({ message: "Access denied. Student role required." });
};

const authorizeCounselor = (req, res, next) => {
  if (req.user && req.user.role === "COUNSELOR") next();
  else res.status(403).json({ message: "Access denied. Counselor role required." });
};

const checkPermission = (permKey) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(403).json({ message: "Forbidden: Authentication required" });
      }

      // Head Admins and Super Admins always bypass
      if (req.user.isHeadAdmin || req.user.role === "SUPER_ADMIN" || req.user.role === "superadmin") {
        return next();
      }

      const SystemConfig = require("../models/SystemConfig");
      const config = await SystemConfig.findOne({ key: "default" });
      const rbacRules = config?.rbacRules || {};
      const userRoleRules = rbacRules[req.user.role] || {};

      if (userRoleRules[permKey] === false) {
        return res.status(403).json({
          message: `Forbidden: Action disabled by institutional RBAC policy (${permKey}: disabled for ${req.user.role}).`
        });
      }

      next();
    } catch (err) {
      next();
    }
  };
};

// ONLY ONE module.exports at the bottom
module.exports = { 
  authorizeRoles, 
  isSuperAdmin, 
  authorizeStudent, 
  authorizeCounselor,
  checkPermission
};