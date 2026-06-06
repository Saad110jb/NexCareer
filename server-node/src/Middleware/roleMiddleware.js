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

// ONLY ONE module.exports at the bottom
module.exports = { 
  authorizeRoles, 
  isSuperAdmin, 
  authorizeStudent, 
  authorizeCounselor 
};