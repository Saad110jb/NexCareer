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

    // 1. Find the Super Admin to access the authorized university list
    const superAdmin = await User.findOne({ role: "SUPER_ADMIN" });
    if (!superAdmin) return res.status(404).json({ message: "System configuration not found" });

    // 2. Extract active domains (e.g., ["nu.edu.pk", "tuf.edu.pk"])
    const activeDomains = superAdmin.universityManagement.authorizedUniversities
      .filter(uni => uni.isActive)
      .map(uni => uni.domain.toLowerCase());

    if (activeDomains.length === 0) {
      return res.status(400).json({ message: "No authorized university domains found in system." });
    }

    // 3. Filter emails that match ANY of the active domains
    const validEmails = emailList.filter(item => {
      const emailDomain = item.email.split("@")[1]?.toLowerCase();
      return activeDomains.includes(emailDomain);
    });

    // 4. Update the whitelist
    superAdmin.universityManagement.whitelistedEmails.push(...validEmails);
    await superAdmin.save();

    res.status(200).json({ 
      message: "Whitelist updated successfully", 
      addedCount: validEmails.length,
      ignoredCount: emailList.length - validEmails.length,
      authorizedDomains: activeDomains
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to update whitelist: " + error.message });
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
  }
};

module.exports = SuperAdminController;