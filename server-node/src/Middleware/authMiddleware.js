const jwt = require("jsonwebtoken");

/**
 * Verifies the JWT and attaches user ID and role to the request object.
 */
const verifyToken = (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res.status(403).json({ message: "Access denied. No token provided[cite: 1446]." });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; // Contains id and role 
    next();
  } catch (err) {
    return res.status(401).json({ message: "Invalid or expired session token[cite: 1446]." });
  }
};

module.exports = { verifyToken };