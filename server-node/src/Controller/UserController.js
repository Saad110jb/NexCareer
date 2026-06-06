const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

/**
 * Controller for managing Secure Authentication and Role-Based Access.
 * Supports root and subdomain institutional emails.
 */
const UserController = {
  /**
   * Authenticate user and identify role for dashboard redirection.
   */
  login: async (req, res) => {
    try {
      const { email, password } = req.body;

      // 1. Find user (Supports any campus email found in DB)
      // .select('+passwordHash') is used if you have 'select: false' in your schema
      const user = await User.findOne({ email: email.toLowerCase().trim() });
      
      if (!user) {
        return res.status(404).json({ message: "Invalid credentials" });
      }

      // 2. Security: Brute Force Protection
      if (user.lockUntil && user.lockUntil > Date.now()) {
        const remainingTime = Math.ceil((user.lockUntil - Date.now()) / (60 * 1000));
        return res.status(403).json({ 
          message: `Account locked. Try again in ${remainingTime} minutes.` 
        });
      }

      // 3. Verify password
      const isMatch = await bcrypt.compare(password, user.passwordHash);
      
      if (!isMatch) {
        user.loginAttempts = (user.loginAttempts || 0) + 1;
        
        if (user.loginAttempts >= 5) {
          user.lockUntil = Date.now() + 2 * 60 * 60 * 1000; // 2 hour lock
        }

        /**
         * CRITICAL FIX: validateBeforeSave: false
         * This prevents the university domain validator from running 
         * again just to update the loginAttempts counter.
         */
        await user.save({ validateBeforeSave: false });
        
        return res.status(401).json({ message: "Invalid credentials" });
      }

      // 4. Success: Reset Security Stats
      user.loginAttempts = 0;
      user.lockUntil = undefined;
      user.lastLoginAt = Date.now();
      await user.save({ validateBeforeSave: false });

      // 5. Generate Role-Based JWT
      const configService = require("../services/configService");
      const saltVersion = await configService.getSaltVersion();
      const token = jwt.sign(
        { id: user._id, role: user.role, saltVersion },
        process.env.JWT_SECRET,
        { expiresIn: "8h" }
      );

      // 6. Institutional Dashboard Redirection
      const dashboardMap = {
        "STUDENT": "/student/dashboard",
        "ADMIN": "/admin/dashboard",
        "COUNSELOR": "/counselor/dashboard",
        "SUPER_ADMIN": "/superadmin/dashboard"
      };

      res.status(200).json({
        token,
        role: user.role,
        redirectPath: dashboardMap[user.role] || "/login",
        user: { 
          id: user._id, 
          fullName: user.fullName, 
          email: user.email 
        }
      });

    } catch (error) {
      // Return 500 with message to help debug during tests
      res.status(500).json({ error: "Login process failed", details: error.message });
    }
  },

  /**
   * Securely fetch profile data.
   */
  getProfile: async (req, res) => {
    try {
      const user = await User.findById(req.user.id).select("-passwordHash");
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      res.status(200).json(user);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
};

module.exports = UserController;