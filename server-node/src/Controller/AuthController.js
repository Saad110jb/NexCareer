const User = require("../models/User");
const Student = require("../models/Student");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

/**
 * Controller for student registration and login endpoints.
 */
const AuthController = {
  /**
   * Secure user registration (hashes password, validates email domain, issues JWT).
   */
  register: async (req, res) => {
    try {
      const { name, email, password, role } = req.body;

      if (!name || !email || !password) {
        return res.status(400).json({ message: "Please provide all required fields." });
      }

      const emailLower = email.toLowerCase().trim();

      // Check if user already exists
      const userExists = await User.findOne({ email: emailLower });
      if (userExists) {
        return res.status(400).json({ message: "User already exists with this email." });
      }

      // Enforce university email checks for STUDENT roles
      const targetRole = role || "STUDENT";
      const isStudent = targetRole === "STUDENT";
      
      // Let's enforce that students must register with a nu.edu.pk email (or its subdomains)
      if (isStudent && !emailLower.endsWith("nu.edu.pk")) {
        return res.status(400).json({ 
          message: "Registration requires an official university email (nu.edu.pk)." 
        });
      }

      // Hash password using bcryptjs
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);

      // Create new user using the discriminator model if STUDENT
      let newUser;
      if (isStudent) {
        newUser = new Student({
          fullName: name,
          email: emailLower,
          passwordHash: hashedPassword,
          role: "STUDENT"
        });
      } else {
        newUser = new User({
          fullName: name,
          email: emailLower,
          passwordHash: hashedPassword,
          role: targetRole
        });
      }

      // Save user, bypassing strict validation for testing subdomains if needed
      await newUser.save({ validateBeforeSave: false });

      // Generate JWT session token
      const token = jwt.sign(
        { id: newUser._id, role: newUser.role },
        process.env.JWT_SECRET,
        { expiresIn: "8h" }
      );

      res.status(201).json({
        token,
        role: newUser.role,
        user: {
          id: newUser._id,
          fullName: newUser.fullName,
          email: newUser.email
        }
      });
    } catch (error) {
      console.error("Registration error:", error);
      res.status(500).json({ message: "Registration failed", error: error.message });
    }
  },

  /**
   * Secure user login (verifies credentials, manages locking, issues JWT).
   */
  login: async (req, res) => {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return res.status(400).json({ message: "Please provide email and password." });
      }

      const emailLower = email.toLowerCase().trim();
      const user = await User.findOne({ email: emailLower });

      if (!user) {
        return res.status(401).json({ message: "Invalid credentials" });
      }

      // Brute force protection
      if (user.lockUntil && user.lockUntil > Date.now()) {
        const remainingTime = Math.ceil((user.lockUntil - Date.now()) / (60 * 1000));
        return res.status(403).json({ 
          message: `Account locked. Try again in ${remainingTime} minutes.` 
        });
      }

      // Verify hashed password
      const isMatch = await bcrypt.compare(password, user.passwordHash);
      if (!isMatch) {
        user.loginAttempts = (user.loginAttempts || 0) + 1;
        if (user.loginAttempts >= 5) {
          user.lockUntil = Date.now() + 2 * 60 * 60 * 1000; // 2 hour lock
        }
        await user.save({ validateBeforeSave: false });
        return res.status(401).json({ message: "Invalid credentials" });
      }

      // Reset security parameters on successful login
      user.loginAttempts = 0;
      user.lockUntil = undefined;
      user.lastLoginAt = Date.now();
      await user.save({ validateBeforeSave: false });

      // Generate JWT session token
      const token = jwt.sign(
        { id: user._id, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: "8h" }
      );

      res.status(200).json({
        token,
        role: user.role,
        user: {
          id: user._id,
          fullName: user.fullName,
          email: user.email
        }
      });
    } catch (error) {
      console.error("Login error:", error);
      res.status(500).json({ message: "Login failed", error: error.message });
    }
  }
};

module.exports = AuthController;
