const User = require("../models/User");
const Admin = require("../models/Admin");
const Course = require("../models/Course");
const JobTrend = require("../models/JobTrend");
const Notification = require("../models/Notification");
const bcrypt = require("bcryptjs");

const SuperAdminController = {
  /**
   * UC-17: Manually Add a Department Admin
   */
  addAdmin: async (req, res) => {
    try {
      const { fullName, email, password, department } = req.body;
      const existingUser = await User.findOne({ email });
      if (existingUser) return res.status(400).json({ message: "User already exists" });

      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(password, salt);

      const newAdmin = new Admin({
        fullName,
        email,
        passwordHash,
        department, 
        role: "ADMIN"
      });

      await newAdmin.save();
      res.status(201).json({ message: "Admin added successfully" });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  /**
   * Feature 3.1: Global Broadcast Notification
   */
  sendGlobalBroadcast: async (req, res) => {
    try {
      const { targetRole, message, priority } = req.body;
      const users = await User.find({ role: targetRole }).select("_id");

      const notifications = users.map(user => ({
        recipient: user._id,
        type: "SYSTEM_UPDATE",
        message: message,
        priority: priority || "MEDIUM",
      }));

      await Notification.insertMany(notifications);
      res.status(200).json({ message: `Broadcast sent to ${users.length} ${targetRole}s` });
    } catch (error) {
      res.status(500).json({ message: "Broadcast failed: " + error.message });
    }
  },

  /**
   * SRS Feature: Analytics and Reporting (3.2.14)
   */
  getSystemOverview: async (req, res) => {
    try {
      const totalStudents = await User.countDocuments({ role: "STUDENT" });
      const activeStudents = await User.countDocuments({ role: "STUDENT", isActive: true });
      
      const departmentalDistribution = await User.aggregate([
        { $match: { role: "STUDENT" } },
        { $group: { _id: "$major", count: { $sum: 1 } } }
      ]);

      const courseStatusSummary = await Course.aggregate([
        { $group: { _id: "$status", count: { $sum: 1 } } }
      ]);

      const marketStats = await JobTrend.aggregate([
        { $unwind: "$requiredSkills" },
        { $group: { _id: "$requiredSkills", frequency: { $sum: 1 } } },
        { $sort: { frequency: -1 } },
        { $limit: 10 }
      ]);

      res.status(200).json({
        students: { totalStudents, activeStudents, departmentalDistribution },
        catalog: { totalCourses: await Course.countDocuments(), courseStatusSummary },
        topMarketSkills: marketStats
      });
    } catch (error) {
      res.status(500).json({ message: "Error fetching system overview: " + error.message });
    }
  },

  /**
   * UC-17: Manage Authorized University Whitelist
   */
  whitelistEmails: async (req, res) => {
  try {
    const { emailList } = req.body; 
    const superAdmin = await User.findOne({ role: "SUPER_ADMIN" });
    
    // Get active domains (e.g., ["nu.edu.pk", "tuf.edu.pk"])
    const activeDomains = superAdmin.universityManagement.authorizedUniversities
      .filter(uni => uni.isActive)
      .map(uni => uni.domain.toLowerCase());

    // Filter emails: Matches if it ends with "@domain" or ".domain"
    const validEmails = emailList.filter(item => {
      const email = item.email.toLowerCase();
      return activeDomains.some(domain => 
        email.endsWith(`@${domain}`) || email.endsWith(`.${domain}`)
      );
    });

    superAdmin.universityManagement.whitelistedEmails.push(...validEmails);
    await superAdmin.save();

    const { logEvent } = require("../services/auditLogService");
    await logEvent(req.user.id, req.user.role, "Changed network access policy");

    res.status(200).json({ 
      message: "Whitelist updated", 
      added: validEmails.length,
      ignored: emailList.length - validEmails.length 
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
},

  /**
   * Security Feature: Unlock User Account
   */
  unlockUserAccount: async (req, res) => {
    try {
      const { userId } = req.params;
      await User.findByIdAndUpdate(userId, {
        loginAttempts: 0,
        lockUntil: null
      });
      res.status(200).json({ message: "Account successfully unlocked" });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  /**
   * UC-13: Scraper Configuration
   */
  updateScraperConfig: async (req, res) => {
    try {
      const { frequency, targetPlatforms } = req.body;
      const superAdmin = await User.findOne({ role: "SUPER_ADMIN" });

      superAdmin.scraperConfig.frequency = frequency;
      superAdmin.scraperConfig.targetPlatforms = targetPlatforms;
      
      await superAdmin.save();
      res.status(200).json({ message: "Scraper configuration saved" });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  register: async (req, res) => {
    try {
      const { name, email, password } = req.body;

      if (!name || !email || !password) {
        return res.status(400).json({ message: "Please provide all required fields." });
      }

      const emailLower = email.toLowerCase().trim();

      // Check if user already exists
      const userExists = await User.findOne({ email: emailLower });
      if (userExists) {
        return res.status(400).json({ message: "User already exists with this email." });
      }

      const SuperAdmin = require("../models/SuperAdmin");
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);

      const newSuperAdmin = new SuperAdmin({
        fullName: name.trim(),
        email: emailLower,
        passwordHash: hashedPassword,
        role: "SUPER_ADMIN",
        isApproved: true
      });

      await newSuperAdmin.save({ validateBeforeSave: false });

      const jwt = require("jsonwebtoken");
      const configService = require("../services/configService");
      const saltVersion = await configService.getSaltVersion();
      const token = jwt.sign(
        { id: newSuperAdmin._id, role: newSuperAdmin.role, saltVersion },
        process.env.JWT_SECRET,
        { expiresIn: "8h" }
      );

      res.status(201).json({
        token,
        role: newSuperAdmin.role,
        user: {
          id: newSuperAdmin._id,
          fullName: newSuperAdmin.fullName,
          email: newSuperAdmin.email
        }
      });
    } catch (error) {
      console.error("Superadmin registration failed:", error);
      res.status(500).json({ message: "Registration failed", error: error.message });
    }
  },

  login: async (req, res) => {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return res.status(400).json({ message: "Please provide email and password." });
      }

      const emailLower = email.toLowerCase().trim();
      const user = await User.findOne({ email: emailLower });

      if (!user || user.role !== "SUPER_ADMIN") {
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

      user.loginAttempts = 0;
      user.lockUntil = undefined;
      user.lastLoginAt = Date.now();
      await user.save({ validateBeforeSave: false });

      const jwt = require("jsonwebtoken");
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
      console.error("Superadmin login failed:", error);
      res.status(500).json({ message: "Login failed", error: error.message });
    }
  },

  // ─── Scraper & Scheduler Controls (UC-13 / Task 4) ─────────────────────────

  /**
   * POST /api/v1/superadmin/scraper/schedule
   * Updates the automatic cron job loop dynamically without a server restart.
   * Body: { expression: string }  e.g. hourly, every 6 hours, daily
   */
  updateScraperSchedule: async (req, res) => {
    try {
      const { expression } = req.body;
      if (!expression) {
        return res.status(400).json({ message: "expression is required (cron string)." });
      }

      const schedulerService = require("../services/schedulerService");
      const result = schedulerService.startScheduler(expression);

      res.status(200).json({
        message: `Scraper schedule updated to: ${result.label}`,
        schedule: result
      });
    } catch (error) {
      console.error("[SuperAdmin] updateScraperSchedule error:", error.message);
      res.status(400).json({ message: error.message });
    }
  },

  /**
   * POST /api/v1/superadmin/scraper/run-now
   * Bypasses cron constraints to execute an immediate data sweep.
   * Returns execution stats after the run completes.
   */
  runScraperNow: async (req, res) => {
    try {
      const marketScraper = require("../services/marketScraper");
      const result = await marketScraper.runScraper();

      if (result.skipped) {
        return res.status(409).json({ message: "Scraper already running — try again shortly." });
      }

      res.status(200).json({
        message: "Manual harvest override complete.",
        result
      });
    } catch (error) {
      console.error("[SuperAdmin] runScraperNow error:", error.message);
      res.status(500).json({ message: "Scraper execution failed: " + error.message });
    }
  },

  /**
   * POST /api/v1/superadmin/model/retrain
   * Triggers retraining on the BERT skill matching layer using newly parsed
   * job market description records.
   * Body: { epochs?: number }
   */
  retrainModel: async (req, res) => {
    try {
      const epochs = parseInt(req.body.epochs, 10) || 5;
      const marketScraper = require("../services/marketScraper");
      const result = await marketScraper.retrainModel(epochs);

      if (result.skipped) {
        return res.status(409).json({ message: "Model retraining already in progress." });
      }

      res.status(200).json({
        message: "BERT skill matching model retrained successfully.",
        result
      });
    } catch (error) {
      console.error("[SuperAdmin] retrainModel error:", error.message);
      res.status(500).json({ message: "Model retraining failed: " + error.message });
    }
  },

  /**
   * GET /api/v1/superadmin/scraper/status
   * Returns current scraper state, scheduler config, model state, and rolling log.
   */
  getScraperStatus: async (req, res) => {
    try {
      const marketScraper   = require("../services/marketScraper");
      const schedulerService = require("../services/schedulerService");

      res.status(200).json({
        scraperState:    marketScraper.getState().scraper,
        modelState:      marketScraper.getState().model,
        schedulerStatus: schedulerService.getSchedulerStatus(),
        logs:            marketScraper.getLogs().slice(-20)   // last 20 entries
      });
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch scraper status: " + error.message });
    }
  },

  /**
   * GET /api/v1/superadmin/audit-logs
   * Retrieves logged tracking items sorted in reverse-chronological order.
   */
  getAuditLogs: async (req, res) => {
    try {
      const AuditLog = require("../models/AuditLog");
      const { search } = req.query;
      let query = {};

      if (search && search.trim() !== "") {
        const cleanSearch = search.trim();
        query.$or = [
          { actorRole: { $regex: cleanSearch, $options: "i" } },
          { eventDescription: { $regex: cleanSearch, $options: "i" } }
        ];

        // Search actorRef by matching fullName or email
        const User = require("../models/User");
        const matchingUsers = await User.find({
          $or: [
            { fullName: { $regex: cleanSearch, $options: "i" } },
            { email: { $regex: cleanSearch, $options: "i" } }
          ]
        }).select("_id");

        if (matchingUsers.length > 0) {
          const userIds = matchingUsers.map(u => u._id);
          query.$or.push({ actorRef: { $in: userIds } });
        }
      }

      const logs = await AuditLog.find(query)
        .populate("actorRef", "fullName email")
        .sort({ createdAt: -1 });

      res.status(200).json(logs);
    } catch (error) {
      res.status(500).json({ message: "Failed to retrieve audit logs: " + error.message });
    }
  },

  /**
   * GET /api/v1/superadmin/system/flags
   * Fetches the current live flag state matrix.
   */
  getSystemFlags: async (req, res) => {
    try {
      const configService = require("../services/configService");
      const flags = await configService.getFlags();
      res.status(200).json(flags);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch feature flags: " + error.message });
    }
  },

  /**
   * PUT /api/v1/superadmin/system/flags
   * Modifies system feature flags.
   */
  updateSystemFlags: async (req, res) => {
    try {
      const configService = require("../services/configService");
      const beforeFlags = await configService.getFlags();
      const updated = await configService.updateFlags(req.body);

      // Detect changed flags
      const changes = [];
      const friendlyMessages = [];
      const getFriendlyFlagMessage = (flagName, afterValue) => {
        const isOnline = afterValue === true;
        switch (flagName) {
          case "AI_CHAT":
            return isOnline
              ? "AI Career Advisor features are now online and available!"
              : "AI Career Advisor is currently offline for maintenance.";
          case "ASSESSMENT_LAB":
            return isOnline
              ? "Skills Assessment and coding challenges are now online and available!"
              : "Skills Assessment and coding challenges are currently offline for maintenance.";
          case "EXTERNAL_COURSES":
            return isOnline
              ? "Course recommendation sync services are now online and available!"
              : "Course recommendation sync services are currently offline for maintenance.";
          case "PAYMENTS":
            return isOnline
              ? "System payment and course checkout features have been enabled by the administrator."
              : "System payment and course checkout features are currently offline for maintenance.";
          default:
            return `System configuration for ${flagName} has been updated.`;
        }
      };

      for (const key in req.body) {
        if (beforeFlags[key] !== updated[key]) {
          changes.push(`${key} changed from ${beforeFlags[key]} to ${updated[key]}`);
          friendlyMessages.push(getFriendlyFlagMessage(key, updated[key]));
        }
      }

      const changeDesc = changes.length > 0 ? changes.join(", ") : "No changes detected";

      // Log to Audit Log (keep technical details for admin audit logs)
      const { logEvent } = require("../services/auditLogService");
      await logEvent(req.user.id, req.user.role, `Updated system feature flags: ${changeDesc}`);

      // Dispatch friendly notifications to active users
      if (friendlyMessages.length > 0) {
        const User = require("../models/User");
        const Notification = require("../models/Notification");
        const activeUsers = await User.find({ isActive: true });

        for (const message of friendlyMessages) {
          for (const user of activeUsers) {
            const settings = user.notificationSettings || {};
            const alertsEnabled = settings.SYSTEM_ALERTS !== false; // Default true
            if (alertsEnabled) {
              await Notification.create({
                recipient: user._id,
                type: "SYSTEM_UPDATE",
                message,
                priority: "HIGH"
              });
              console.log(`[Backend Notification Dispatch] Recipient: ${user.email} (${user.role}), Msg: "${message}"`);
            }
          }
        }
      }

      res.status(200).json({ message: "Feature flags updated successfully", flags: updated });
    } catch (error) {
      res.status(500).json({ message: "Failed to update feature flags: " + error.message });
    }
  },

  /**
   * POST /api/v1/superadmin/security/rotate-keys
   * Increments the JWT salt version, invalidating all existing sessions.
   */
  rotateKeys: async (req, res) => {
    try {
      const configService = require("../services/configService");
      const newSaltVersion = await configService.incrementSaltVersion();
      
      const { logEvent } = require("../services/auditLogService");
      await logEvent(req.user.id, req.user.role, "Super Admin rotated system keys and invalidated all active sessions");

      // Notify all active users about session invalidation
      const User = require("../models/User");
      const Notification = require("../models/Notification");
      const activeUsers = await User.find({ isActive: true });

      for (const user of activeUsers) {
        const settings = user.notificationSettings || {};
        const alertsEnabled = settings.SYSTEM_ALERTS !== false;
        if (alertsEnabled) {
          const message = "[Security Alert] System security keys were rotated. Active sessions have been invalidated.";
          await Notification.create({
            recipient: user._id,
            type: "SYSTEM_UPDATE",
            message,
            priority: "HIGH"
          });
          console.log(`[Backend Notification Dispatch] Recipient: ${user.email} (${user.role}), Msg: "${message}"`);
        }
      }

      res.status(200).json({ success: true, message: "Security keys rotated successfully. All active sessions invalidated.", saltVersion: newSaltVersion });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * GET /api/v1/superadmin/security/locked-users
   * Retrieves a list of users whose accounts are locked.
   */
  getLockedUsers: async (req, res) => {
    try {
      const locked = await User.find({ lockUntil: { $gt: new Date() } }).select("fullName email role loginAttempts lockUntil");
      res.status(200).json(locked);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch locked users: " + error.message });
    }
  },

  /**
   * GET /api/v1/superadmin/security/head-admins
   * Retrieves all Head Admin users.
   */
  getHeadAdmins: async (req, res) => {
    try {
      const headAdmins = await Admin.find({ role: "ADMIN", isHeadAdmin: true }).select("fullName email department isApproved createdAt");
      res.status(200).json(headAdmins);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch Head Admins: " + error.message });
    }
  },

  /**
   * DELETE /api/v1/superadmin/security/head-admins/:id
   * Revokes and deletes a Head Admin account.
   */
  deleteHeadAdmin: async (req, res) => {
    try {
      const { id } = req.params;
      const targetUser = await User.findById(id);
      if (!targetUser) {
        return res.status(404).json({ message: "Head Admin not found." });
      }

      if (req.user.id.toString() === targetUser._id.toString()) {
        return res.status(403).json({ message: "Lockout Prevention: Self-deletion is forbidden." });
      }

      await User.findByIdAndDelete(id);
      
      const { logEvent } = require("../services/auditLogService");
      await logEvent(req.user.id, req.user.role, `Deleted Head Admin account for ${targetUser.email}`);

      res.status(200).json({ success: true, message: "Head Admin deleted successfully." });
    } catch (error) {
      res.status(500).json({ message: "Error deleting Head Admin: " + error.message });
    }
  },

  /**
   * GET /api/v1/superadmin/security/pending-admins
   * Retrieves pending admin registrations.
   */
  getPendingAdmins: async (req, res) => {
    try {
      const pendingAdmins = await Admin.find({ role: "ADMIN", isApproved: false }).select("-passwordHash").sort({ createdAt: -1 });
      res.status(200).json(pendingAdmins);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch pending admins: " + error.message });
    }
  },

  /**
   * PUT /api/v1/superadmin/security/approve-admin/:id
   * Approves a pending admin registration.
   */
  approveAdmin: async (req, res) => {
    try {
      const { id } = req.params;
      const user = await Admin.findOne({ _id: id, role: "ADMIN" });
      if (!user) return res.status(404).json({ message: "Admin not found." });

      user.isApproved = true;
      await user.save({ validateBeforeSave: false });

      try {
        const Notification = require("../models/Notification");
        await Notification.create({
          recipient: user._id,
          type: "SYSTEM_UPDATE",
          message: "Your Admin account registration has been approved. Welcome to NexCareer!",
          priority: "HIGH"
        });
      } catch (err) {
        console.error("Failed to send approval notification:", err);
      }

      const { logEvent } = require("../services/auditLogService");
      await logEvent(req.user.id, req.user.role, `Approved Admin account registration for ${user.email}`);

      res.status(200).json({ message: "Admin approved successfully", user });
    } catch (error) {
      res.status(500).json({ message: "Failed to approve admin: " + error.message });
    }
  },

  /**
   * DELETE /api/v1/superadmin/security/reject-admin/:id
   * Rejects a pending admin registration.
   */
  rejectAdmin: async (req, res) => {
    try {
      const { id } = req.params;
      const user = await Admin.findOneAndDelete({ _id: id, role: "ADMIN", isApproved: false });
      if (!user) return res.status(404).json({ message: "Pending Admin not found." });

      const { logEvent } = require("../services/auditLogService");
      await logEvent(req.user.id, req.user.role, `Rejected Admin account registration for ${user.email}`);

      res.status(200).json({ message: "Admin registration rejected." });
    } catch (error) {
      res.status(500).json({ message: "Failed to reject admin: " + error.message });
    }
  }
};

module.exports = SuperAdminController;