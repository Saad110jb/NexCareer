const Profile = require("../models/Profile");
const { processTranscriptAndInputs, suggestSkills } = require("../services/nlpService");

/**
 * Controller for managing student profiles and automated AI interest tagging.
 */
const ProfileController = {
  /**
   * Retrieves the profile of the currently logged-in user.
   */
  getProfile: async (req, res) => {
    try {
      const userId = req.user._id;

      // Find the profile linked to the authenticated user
      let profile = await Profile.findOne({ user: userId });

      // If no profile exists yet, return an empty template structure to the client
      if (!profile) {
        return res.status(200).json({
          academicDetails: { university: "", major: "", gpa: 0 },
          skills: [],
          interests: [],
          parsedCourses: [],
          rawInputText: "",
          transcriptUrl: ""
        });
      }

      const profileObj = profile.toObject ? profile.toObject() : profile;
      profileObj.userId = userId;
      res.status(200).json(profileObj);
    } catch (error) {
      console.error("Error fetching profile:", error);
      res.status(500).json({ message: "Failed to retrieve profile data.", error: error.message });
    }
  },

  /**
   * Creates or updates the profile for the currently logged-in user.
   * Runs the AI interest extraction service on profile bio/interests text and uploaded transcript before saving.
   */
  updateProfile: async (req, res) => {
    try {
      const userId = req.user._id;
      const { academicDetails, skills, rawInputText } = req.body || {};

      // Handle multipart Form-data parsing for nested fields or lists
      let academicDetailsObj;
      if (academicDetails !== undefined) {
        if (typeof academicDetails === "string") {
          try {
            academicDetailsObj = JSON.parse(academicDetails);
          } catch (e) {
            academicDetailsObj = {};
          }
        } else {
          academicDetailsObj = academicDetails;
        }
      }

      let skillsObj;
      if (skills !== undefined) {
        if (typeof skills === "string") {
          try {
            skillsObj = JSON.parse(skills);
          } catch (e) {
            skillsObj = skills.split(",").map(s => s.trim()).filter(Boolean);
          }
        } else if (Array.isArray(skills)) {
          skillsObj = skills;
        } else {
          skillsObj = [];
        }
      }

      // Check if a file was uploaded
      const fileBuffer = req.file ? req.file.buffer : null;

      // Seamlessly trigger NLP interest keyword extraction on the raw text input and the PDF buffer
      const { interests, parsedCourses } = await processTranscriptAndInputs(
        rawInputText || "",
        fileBuffer
      );

      // Check if a profile already exists for this user
      let profile = await Profile.findOne({ user: userId });

      // Determine which parsed courses to use (newly parsed from upload, or existing stored ones)
      let currentParsedCourses = parsedCourses;
      if (profile && !req.file) {
        currentParsedCourses = profile.parsedCourses || [];
      }

      // Explicitly incorporate manually added skills and verified courses to the interest profile
      const combinedSet = new Set([
        ...interests,
        ...currentParsedCourses.map(c => typeof c === 'string' ? c : c.name),
        ...(skillsObj || []).map(s => s.toLowerCase().trim())
      ]);
      const finalInterests = Array.from(combinedSet);

      if (profile) {
        // Update existing profile fields
        if (academicDetailsObj !== undefined) {
          const universityToSave = profile.academicDetails.university 
            ? profile.academicDetails.university 
            : (academicDetailsObj.university || "");

          profile.academicDetails = {
            university: universityToSave,
            major: academicDetailsObj.major !== undefined ? academicDetailsObj.major : profile.academicDetails.major,
            gpa: academicDetailsObj.gpa !== undefined ? academicDetailsObj.gpa : profile.academicDetails.gpa
          };
        }
        
        if (skillsObj !== undefined) {
          profile.skills = skillsObj;
        }

        if (rawInputText !== undefined) {
          profile.rawInputText = rawInputText;
        }

        if (req.file) {
          profile.transcriptUrl = `uploads/transcripts/${req.file.originalname}`;
        }

        // Save parsed courses with passing grades
        // If a new file was uploaded, merge/update parsedCourses; otherwise keep existing ones
        if (req.file) {
          profile.parsedCourses = parsedCourses;
        }

        profile.interests = finalInterests;

        await profile.save();
      } else {
        // Create new profile record
        profile = new Profile({
          user: userId,
          academicDetails: academicDetailsObj || { university: "", major: "", gpa: 0 },
          skills: skillsObj || [],
          interests: finalInterests,
          parsedCourses: parsedCourses || [],
          rawInputText: rawInputText || "",
          transcriptUrl: req.file ? `uploads/transcripts/${req.file.originalname}` : ""
        });

        await profile.save();
      }

      if (req.user.role === "STUDENT") {
        try {
          const User = require("../models/User");
          const Notification = require("../models/Notification");
          const counselors = await User.find({ role: "COUNSELOR" });
          const studentUser = await User.findById(userId);
          for (const c of counselors) {
            const settings = c.notificationSettings || {};
            const alertsEnabled = settings.COUNSELOR_ALERTS !== false; // Default true
            if (alertsEnabled) {
              await Notification.create({
                recipient: c._id,
                type: "INTERVENTION_NEEDED",
                message: `Student "${studentUser.fullName}" has updated their academic profile. Review required.`,
                priority: "MEDIUM",
                metadata: {
                  studentId: userId,
                  link: "/counselor/monitoring"
                }
              });
            }
          }
        } catch (counselorNotifErr) {
          console.error("Failed to notify counselors of profile update:", counselorNotifErr.message);
        }
      }

      res.status(200).json(profile);
    } catch (error) {
      console.error("Error updating profile:", error);
      res.status(500).json({ message: "Failed to update profile data.", error: error.message });
    }
  },

  /**
   * Suggests technical skills using AI semantic expansion based on a query parameter.
   */
  suggestSkills: async (req, res) => {
    try {
      const { query } = req.query;
      const suggestions = await suggestSkills(query);
      res.status(200).json(suggestions);
    } catch (error) {
      console.error("Error suggesting skills:", error);
      res.status(500).json({ message: "Failed to fetch skill suggestions.", error: error.message });
    }
  },

  getNotificationSettings: async (req, res) => {
    try {
      const User = require("../models/User");
      const user = await User.findById(req.user._id || req.user.id);
      if (!user) {
        return res.status(404).json({ message: "User not found." });
      }
      res.status(200).json(user.notificationSettings || {
        AUDIT_ALERTS: user.role === "SUPER_ADMIN",
        NEW_ELECTIVES: user.role === "STUDENT",
        ASSESSMENT_ALERTS: user.role === "STUDENT" || user.role === "ADMIN",
        COUNSELOR_ALERTS: user.role === "COUNSELOR",
        SYSTEM_ALERTS: true
      });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  updateNotificationSettings: async (req, res) => {
    try {
      const User = require("../models/User");
      const user = await User.findById(req.user._id || req.user.id);
      if (!user) {
        return res.status(404).json({ message: "User not found." });
      }

      if (!user.notificationSettings) {
        user.notificationSettings = {};
      }

      const settingsKeys = ["AUDIT_ALERTS", "NEW_ELECTIVES", "ASSESSMENT_ALERTS", "COUNSELOR_ALERTS", "SYSTEM_ALERTS"];
      for (const key of settingsKeys) {
        if (req.body[key] !== undefined) {
          user.notificationSettings[key] = Boolean(req.body[key]);
        }
      }

      await user.save({ validateBeforeSave: false });
      res.status(200).json({ message: "Notification settings updated successfully", settings: user.notificationSettings });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
};

module.exports = ProfileController;
