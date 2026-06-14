const User = require("../models/User");
const Student = require("../models/Student");
const Admin = require("../models/Admin");
const Counsler = require("../models/Counsler");
const SuperAdmin = require("../models/SuperAdmin");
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

      // Enforce university email checks for non-SUPER_ADMIN roles
      const targetRole = (role || "STUDENT").toUpperCase();
      if (targetRole === "SUPER_ADMIN") {
        return res.status(400).json({ message: "Super Admin registration is disabled." });
      }
      if (targetRole !== "SUPER_ADMIN" && !emailLower.endsWith("nu.edu.pk")) {
        return res.status(400).json({ 
          message: "Registration requires an official university email (nu.edu.pk)." 
        });
      }

      // Hash password using bcryptjs
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);

      // Create new user using the discriminator model
      let newUser;
      if (targetRole === "STUDENT") {
        newUser = new Student({
          fullName: name,
          email: emailLower,
          passwordHash: hashedPassword,
          role: "STUDENT",
          isApproved: false
        });
      } else if (targetRole === "ADMIN") {
        newUser = new Admin({
          fullName: name,
          email: emailLower,
          passwordHash: hashedPassword,
          role: "ADMIN",
          isApproved: false,
          department: "Computer Science"
        });
      } else if (targetRole === "COUNSELOR") {
        newUser = new Counsler({
          fullName: name,
          email: emailLower,
          passwordHash: hashedPassword,
          role: "COUNSELOR",
          isApproved: false
        });
      } else if (targetRole === "SUPER_ADMIN") {
        newUser = new SuperAdmin({
          fullName: name,
          email: emailLower,
          passwordHash: hashedPassword,
          role: "SUPER_ADMIN",
          isApproved: false
        });
      } else {
        newUser = new User({
          fullName: name,
          email: emailLower,
          passwordHash: hashedPassword,
          role: targetRole,
          isApproved: false
        });
      }

      // Save user, bypassing strict validation for testing subdomains if needed
      await newUser.save({ validateBeforeSave: false });

      // Dispatch pending approval alerts
      try {
        const Notification = require("../models/Notification");
        if (targetRole === "ADMIN") {
          const superAdmins = await User.find({ role: "SUPER_ADMIN" });
          for (const sa of superAdmins) {
            await Notification.create({
              recipient: sa._id,
              type: "SYSTEM_UPDATE",
              message: `New Admin user registration "${name}" is pending your approval.`,
              priority: "HIGH"
            });
          }
        } else {
          const admins = await User.find({ role: "ADMIN" });
          for (const a of admins) {
            const settings = a.notificationSettings || {};
            const alertsEnabled = settings.SYSTEM_ALERTS !== false;
            if (alertsEnabled) {
              await Notification.create({
                recipient: a._id,
                type: "SYSTEM_UPDATE",
                message: `New ${targetRole} user registration "${name}" is pending approval.`,
                priority: "HIGH"
              });
            }
          }
        }
      } catch (notifErr) {
        console.error("Failed to notify admins of user registration:", notifErr.message);
      }

      // Do NOT issue JWT token upon registration as account is pending.
      // Return a 201 with success message.
      res.status(201).json({
        message: "Registration successful. Pending admin approval.",
        role: newUser.role,
        user: {
          id: newUser._id,
          fullName: newUser.fullName,
          email: newUser.email,
          isApproved: newUser.isApproved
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
      if (user.isApproved === false && user.role !== "SUPER_ADMIN" && user.role !== "superadmin") {
        return res.status(403).json({ message: "Your account is pending admin approval." });
      }

      user.loginAttempts = 0;
      user.lockUntil = undefined;
      user.lastLoginAt = Date.now();
      await user.save({ validateBeforeSave: false });

      // Generate JWT session token
      const configService = require("../services/configService");
      const saltVersion = await configService.getSaltVersion();
      const token = jwt.sign(
        { id: user._id, role: user.role, saltVersion },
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
  },

  /**
   * Flow B: Restricted Public Self-Sign-Up (Pending Approval Access)
   */
  signup: async (req, res) => {
    try {
      const { name, email, password, role } = req.body;

      if (!name || !email || !password) {
        return res.status(400).json({ message: "Please provide all required fields." });
      }

      const emailLower = email.toLowerCase().trim();

      // Strict Domain Validation (Exception Flow)
      const domainRegex = /^[a-zA-Z0-9._%+-]+@nu\.edu\.pk$/;
      if (!domainRegex.test(emailLower)) {
        return res.status(400).json({ message: "University Domain Required" });
      }

      // Uniqueness Check
      const userExists = await User.findOne({ email: emailLower });
      if (userExists) {
        return res.status(400).json({ message: "User already exists with this email." });
      }

      const targetRole = (role || "STUDENT").toUpperCase();
      if (targetRole === "SUPER_ADMIN") {
        return res.status(400).json({ message: "Super Admin registration is disabled." });
      }

      // Hash password using bcryptjs
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);

      let newUser;
      if (targetRole === "STUDENT") {
        newUser = new Student({
          fullName: name,
          email: emailLower,
          passwordHash: hashedPassword,
          role: "STUDENT",
          isApproved: false
        });
      } else if (targetRole === "COUNSELOR") {
        newUser = new Counsler({
          fullName: name,
          email: emailLower,
          passwordHash: hashedPassword,
          role: "COUNSELOR",
          isApproved: false
        });
      } else {
        newUser = new User({
          fullName: name,
          email: emailLower,
          passwordHash: hashedPassword,
          role: targetRole,
          isApproved: false
        });
      }

      await newUser.save({ validateBeforeSave: false });

      // Dispatch pending approval alerts to relevant administrators
      try {
        const Notification = require("../models/Notification");
        const notifyRole = targetRole === "ADMIN" ? "SUPER_ADMIN" : "ADMIN";
        const notifyUsers = await User.find({ role: notifyRole });

        for (const u of notifyUsers) {
          const settings = u.notificationSettings || {};
          const alertsEnabled = settings.SYSTEM_ALERTS !== false; // Default true
          if (alertsEnabled) {
            await Notification.create({
              recipient: u._id,
              type: "SYSTEM_UPDATE",
              message: `New ${targetRole} user registration "${name}" is pending approval.`,
              priority: "HIGH"
            });
          }
        }
      } catch (notifErr) {
        console.error("Failed to notify admins of user registration:", notifErr.message);
      }

      // Notification stub
      console.log(`[Email Stub] Self-sign-up registration welcome/pending email notification sent to ${emailLower}`);

      res.status(201).json({
        message: "Registration successful. Pending admin approval.",
        user: {
          id: newUser._id,
          fullName: newUser.fullName,
          email: newUser.email,
          role: newUser.role,
          isApproved: newUser.isApproved
        }
      });
    } catch (error) {
      console.error("Signup error:", error);
      res.status(500).json({ message: "Signup failed", error: error.message });
    }
  },

  /**
   * Returns the currently authenticated user's own record (used by frontend to determine permissions).
   */
  getMe: async (req, res) => {
    try {
      const user = await User.findById(req.user.id).select("-passwordHash");
      if (!user) {
        return res.status(404).json({ message: "User not found." });
      }
      res.status(200).json(user);
    } catch (error) {
      console.error("GetMe error:", error);
      res.status(500).json({ message: "Failed to retrieve user.", error: error.message });
    }
  }
};

module.exports = AuthController;
