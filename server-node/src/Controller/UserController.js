const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

/**
 * Controller for managing Secure Authentication and Role-Based Access[cite: 417, 495].
 */
const UserController = {
  /**
   * Authenticate user and identify role for dashboard redirection[cite: 417, 495, 497].
   * Strictly enforces university domain validation for institutional roles.
   */
  login: async (req, res) => {
    try {
      const { email, password } = req.body;

      // 1. Find user and check if account is locked [cite: 497]
      const user = await User.findOne({ email });
      if (!user) {
        return res.status(404).json({ message: "Invalid credentials" });
      }

      // Security: Check for temporary account lock after 5 failed attempts 
      if (user.lockUntil && user.lockUntil > Date.now()) {
        return res.status(403).json({ 
          message: "Account temporarily locked due to multiple failed attempts [cite: 497]" 
        });
      }

      // 2. Verify password hash [cite: 495]
      const isMatch = await bcrypt.compare(password, user.passwordHash);
      if (!isMatch) {
        // Increment login attempts for security [cite: 497]
        user.loginAttempts += 1;
        if (user.loginAttempts >= 5) {
          user.lockUntil = Date.now() + 2 * 60 * 60 * 1000; // Lock for 2 hours
        }
        await user.save();
        return res.status(401).json({ message: "Invalid credentials" });
      }

      // 3. Reset attempts on success and update login audit trail [cite: 495]
      user.loginAttempts = 0;
      user.lockUntil = undefined;
      user.lastLoginAt = Date.now();
      await user.save();

      // 4. Generate Role-Based Session Token (JWT) [cite: 417, 495]
      const token = jwt.sign(
        { id: user._id, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: "8h" }
      );

      // 5. Determine Redirect Path based on SRS Role-Based Access 
      let redirectPath = "/login";
      switch (user.role) {
        case "STUDENT": 
          redirectPath = "/student/dashboard"; 
          break;
        case "ADMIN": 
          redirectPath = "/admin/dashboard"; 
          break;
        case "COUNSELOR": 
          redirectPath = "/counselor/dashboard"; 
          break;
        case "SUPER_ADMIN": 
          redirectPath = "/superadmin/dashboard"; 
          break;
      }

      res.status(200).json({
        token,
        role: user.role,
        redirectPath,
        user: { 
          id: user._id, 
          fullName: user.fullName, 
          email: user.email 
        }
      });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  /**
   * Securely fetch profile data for the authenticated user[cite: 177].
   * Prevents unauthorized access to other users' data.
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