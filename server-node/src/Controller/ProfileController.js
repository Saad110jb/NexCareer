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

      res.status(200).json(profile);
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
  }
};

module.exports = ProfileController;
