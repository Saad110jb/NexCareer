const User = require("../models/User");
const Counselor = require("../models/Counsler"); // Discriminator model
const Student = require("../models/Student");
const Notification = require("../models/Notification");

/**
 * Controller for Faculty Counselor Operations.
 * Implements UC-09, SRS Intervention Alerts, and Progress Monitoring.
 */
const CounselorController = {

  // ==========================================
  // 1. PROFILE MANAGEMENT (SRS 135)
  // ==========================================

  /**
   * Initialize or update Counselor professional profile.
   */
  updateCounselorProfile: async (req, res) => {
    try {
      const { specialization, qualification, yearsExperience, availableDays, bio } = req.body;
      
      const counselor = await Counselor.findByIdAndUpdate(
        req.user.id,
        {
          $set: {
            specialization,
            qualification,
            yearsExperience,
            availableDays,
            bio
          }
        },
        { new: true, runValidators: true }
      );

      res.status(200).json({ message: "Professional profile updated", counselor });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  // ==========================================
  // 2. MENTORSHIP & STUDENT TRACKING (UC-09)
  // ==========================================

  /**
   * UC-09: Retrieve all students assigned to this counselor.
   * Includes academic snapshots for progress monitoring.
   */
  getAssignedStudents: async (req, res) => {
    try {
      const counselor = await Counselor.findById(req.user.id)
        .populate({
          path: "assignedStudents",
          select: "fullName email academicRepository aiIntelligenceHub recommendations",
        });

      res.status(200).json({
        totalStudents: counselor.assignedStudents.length,
        students: counselor.assignedStudents
      });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  /**
   * Log a mentorship session and check for "At-Risk" alignment.
   * Triggers an alert if a student's current plan deviates from AI predictions.
   */
  logMentorshipSession: async (req, res) => {
    try {
      const { studentId, notes, alignmentWarningSent } = req.body;

      const logEntry = {
        studentId,
        notes,
        alignmentWarningSent,
        sessionDate: new Date()
      };

      await Counselor.findByIdAndUpdate(req.user.id, {
        $push: { mentorshipLogs: logEntry }
      });

      // If a warning is sent, notify the student via the System Update channel
      if (alignmentWarningSent) {
        await Notification.create({
          recipient: studentId,
          type: "SYSTEM_UPDATE",
          message: "Your Counselor has flagged a potential misalignment in your elective roadmap. Please check your mentorship logs.",
          priority: "HIGH"
        });
      }

      res.status(201).json({ message: "Mentorship session logged successfully" });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  // ==========================================
  // 3. INTERVENTION ALERTS & REVIEWS
  // ==========================================

  /**
   * SRS Feature: Review Student Skill Gaps.
   * Allows the counselor to view the AI-generated gap report to offer human advice.
   */
  getStudentIntelligence: async (req, res) => {
    try {
      const { studentId } = req.params;
      
      const student = await Student.findById(studentId)
        .select("fullName email aiIntelligenceHub academicRepository");

      if (!student) return res.status(404).json({ message: "Student not found" });

      // Log event
      const { logEvent } = require("../services/auditLogService");
      const studentIdentifier = student.email ? student.email.split("@")[0].toUpperCase() : studentId;
      await logEvent(req.user.id, req.user.role, `Opened student file ${studentIdentifier}`);

      res.status(200).json({
        name: student.fullName,
        gaps: student.aiIntelligenceHub.skillGapReport,
        verifiedSkills: student.aiIntelligenceHub.verifiedSkills,
        predictions: student.aiIntelligenceHub.careerPredictions
      });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  // ==========================================
  // 4. ANALYTICS (SRS 3.2.14)
  // ==========================================

  /**
   * Provides the counselor with a summary of their mentorship impact.
   */
  getMentorshipStats: async (req, res) => {
    try {
      const counselor = await Counselor.findById(req.user.id);
      
      const totalSessions = counselor.mentorshipLogs.length;
      const warningsIssued = counselor.mentorshipLogs.filter(log => log.alignmentWarningSent).length;

      res.status(200).json({
        activeStudents: counselor.assignedStudents.length,
        totalSessions,
        warningsIssued,
        rating: counselor.ratingAvg
      });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
};

module.exports = CounselorController;