/**
 * Middleware for Role-Based Access Control (RBAC).
 * This layer ensures that only users with specific institutional roles
 * can access protected dashboards and administrative features.
 */

/**
 * General Authorization: Restricts access to a list of specified roles.
 * Used for routes accessible by multiple stakeholders (e.g., Admin AND Super Admin).
 * @param {Array} allowedRoles - Array of roles like ["ADMIN", "SUPER_ADMIN", "COUNSELOR"]
 */
const authorizeRoles = (allowedRoles) => {
  return (req, res, next) => {
    // req.user is populated by the verifyToken middleware 
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ 
        message: "Forbidden: You do not have permission to access this resource[cite: 174, 497]." 
      });
    }
    next();
  };
};

/**
 * Super Admin Gatekeeper: Specifically restricts access to system governance[cite: 147].
 * Ensures only the primary 1-2 Super Admins can manage university whitelists
 * and scraper configurations[cite: 410, 419, 500].
 */
const isSuperAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== "SUPER_ADMIN") {
    return res.status(403).json({ 
      message: "Forbidden: This action requires Super Admin privileges[cite: 497]." 
    });
  }
  next();
};

module.exports = {
  authorizeRoles,
  isSuperAdmin
};