/**
 * ExternalCourseController.js
 *
 * Thin controller layer for the external course caching pipeline (UC-13).
 * Delegates all heavy lifting to externalCourseService.js.
 */

const ExternalCourseCache = require("../models/ExternalCourseCache");
const { syncExternalCourses } = require("../services/externalCourseService");

const ExternalCourseController = {
  /**
   * POST /api/v1/superadmin/external-courses/sync
   * Super Admin–only trigger: pulls courses from Udemy + Coursera for a given
   * keyword and upserts them into the local ExternalCourseCache collection.
   *
   * Body: { keyword?: string }
   * Returns: sync statistics { keyword, udemyCount, courseraCount, upserted, modified, total }
   */
  triggerSync: async (req, res) => {
    try {
      const keyword = (req.body.keyword || "programming").trim();
      if (!keyword) {
        return res.status(400).json({ message: "keyword is required." });
      }

      const stats = await syncExternalCourses(keyword);

      // Dispatch notification for sync complete
      try {
        const User = require("../models/User");
        const Notification = require("../models/Notification");
        const students = await User.find({ role: "STUDENT" });
        for (const s of students) {
          const settings = s.notificationSettings || {};
          const alertsEnabled = settings.NEW_ELECTIVES !== false; // Default true
          if (alertsEnabled) {
            await Notification.create({
              recipient: s._id,
              type: "ELECTIVE_MATCH",
              message: `New elective courses synced for domain "${keyword}". Check your matches!`,
              priority: "MEDIUM",
              metadata: {
                link: "/student/dashboard"
              }
            });
          }
        }
      } catch (notifErr) {
        console.error("[ExternalCourseController] Failed to dispatch sync alerts:", notifErr.message);
      }

      res.status(200).json({
        message: `Sync complete for keyword "${keyword}"`,
        stats
      });
    } catch (error) {
      console.error("[ExternalCourseController] triggerSync error:", error.message);
      res.status(500).json({ message: "Sync failed: " + error.message });
    }
  },

  /**
   * GET /api/v1/superadmin/external-courses   (protected)
   * GET /api/v1/courses/external              (public/student-facing)
   *
   * Paginated read from ExternalCourseCache.
   * Query params:
   *   platform  – "Udemy" | "Coursera" | "edX" (optional, filters by platform)
   *   page      – page number (default: 1)
   *   limit     – items per page (default: 20, max: 50)
   *   keyword   – partial text search in title/description (optional)
   */
  getCachedCourses: async (req, res) => {
    try {
      const { platform, keyword } = req.query;
      const page  = Math.max(1, parseInt(req.query.page, 10)  || 1);
      const limit = Math.min(50, parseInt(req.query.limit, 10) || 20);
      const skip  = (page - 1) * limit;

      const filter = {};
      if (platform && ["Udemy", "Coursera", "edX"].includes(platform)) {
        filter.platform = platform;
      }
      if (keyword && keyword.trim()) {
        filter.$or = [
          { title:       { $regex: keyword.trim(), $options: "i" } },
          { description: { $regex: keyword.trim(), $options: "i" } },
          { matchedSkills: { $in: [new RegExp(keyword.trim(), "i")] } }
        ];
      }

      const [courses, total] = await Promise.all([
        ExternalCourseCache.find(filter)
          .sort({ rating: -1, lastSyncedAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        ExternalCourseCache.countDocuments(filter)
      ]);

      res.status(200).json({
        courses,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit)
        }
      });
    } catch (error) {
      console.error("[ExternalCourseController] getCachedCourses error:", error.message);
      res.status(500).json({ message: "Failed to retrieve courses: " + error.message });
    }
  },

  /**
   * POST /api/v1/superadmin/external-courses/manual
   * Super Admin-only manual course provisioning.
   * Body: { title, platform, enrollmentLink, matchedSkills, description, rating, numStudents, imageUrl }
   */
  addManualCourse: async (req, res) => {
    try {
      const { title, platform, enrollmentLink, matchedSkills, description, rating, numStudents, imageUrl } = req.body;

      if (!title || !platform || !enrollmentLink) {
        return res.status(400).json({ message: "title, platform, and enrollmentLink are required." });
      }

      if (!["Coursera", "Udemy", "edX"].includes(platform)) {
        return res.status(400).json({ message: "platform must be Coursera, Udemy, or edX." });
      }

      // Generate a unique externalId for manual entries
      const externalId = `manual_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;

      // Parse matchedSkills (ensuring lowercase and trimmed array of strings)
      const skillsArray = Array.isArray(matchedSkills)
        ? matchedSkills.map(s => s.toLowerCase().trim()).filter(Boolean)
        : typeof matchedSkills === "string"
          ? matchedSkills.split(",").map(s => s.toLowerCase().trim()).filter(Boolean)
          : [];

      const newCourse = new ExternalCourseCache({
        platform,
        externalId,
        title: title.trim(),
        description: description ? description.trim() : "",
        matchedSkills: skillsArray,
        enrollmentLink: enrollmentLink.trim(),
        imageUrl: imageUrl ? imageUrl.trim() : "",
        rating: rating ? parseFloat(rating) : 0,
        numStudents: numStudents ? parseInt(numStudents, 10) : 0,
        lastSyncedAt: new Date()
      });

      await newCourse.save();

      // Dispatch notifications to students with NEW_ELECTIVES enabled
      try {
        const User = require("../models/User");
        const Notification = require("../models/Notification");
        const students = await User.find({ role: "STUDENT" });
        for (const s of students) {
          const settings = s.notificationSettings || {};
          const alertsEnabled = settings.NEW_ELECTIVES !== false; // Default true
          if (alertsEnabled) {
            await Notification.create({
              recipient: s._id,
              type: "ELECTIVE_MATCH",
              message: `New elective course "${title.trim()}" is now available on ${platform}!`,
              priority: "MEDIUM",
              metadata: {
                courseId: newCourse._id,
                link: "/student/dashboard"
              }
            });
          }
        }
      } catch (notifErr) {
        console.error("[ExternalCourseController] Failed to dispatch new course alerts:", notifErr.message);
      }

      res.status(201).json({
        message: "Custom external course registered successfully.",
        course: newCourse
      });
    } catch (error) {
      console.error("[ExternalCourseController] addManualCourse error:", error.message);
      res.status(500).json({ message: "Failed to register custom course: " + error.message });
    }
  }
};

module.exports = ExternalCourseController;
