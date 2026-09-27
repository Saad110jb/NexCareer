const User = require("../models/User");
const Counselor = require("../models/Counsler"); // Discriminator model
const Student = require("../models/Student");
const Notification = require("../models/Notification");
const Recommendation = require("../models/Recommendation");
const Course = require("../models/Course");
const CounselorNote = require("../models/CounselorNote");
const CounselorMessage = require("../models/CounselorMessage");
const CounselorRecommendation = require("../models/CounselorRecommendation");

/**
 * Controller for Faculty Counselor Operations.
 * Implements UC-09, SRS Intervention Alerts, and Progress Monitoring.
 * 
 * Features:
 *  1. Student Profile Viewer
 *  2. Recommendation Control
 *  3. Feedback / Notes System
 *  4. Communication Module (Messaging)
 *  5. Analytics and Comparison
 *  6. Alert System
 *  7. Report Generation
 *  8. RBAC (enforced via middleware)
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
  // 2. STUDENT PROFILE VIEWER (Feature #1)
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
          select: "fullName email academicRepository aiIntelligenceHub recommendations interests careerGoals major graduationYear",
        });

      if (!counselor) {
        return res.status(404).json({ message: "Counselor not found" });
      }

      res.status(200).json({
        totalStudents: counselor.assignedStudents.length,
        students: counselor.assignedStudents
      });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  /**
   * Feature #1: Full student detail view — profile, scores, recommendations, 
   * completed courses, AI intelligence hub, and auto-generated strength/weakness summary.
   */
  getStudentDetail: async (req, res) => {
    try {
      const { studentId } = req.params;

      // Verify student is assigned to this counselor
      const counselor = await Counselor.findById(req.user.id);
      if (!counselor.assignedStudents.map(id => id.toString()).includes(studentId)) {
        return res.status(403).json({ message: "Student is not assigned to you." });
      }

      const student = await Student.findById(studentId)
        .select("fullName email academicRepository aiIntelligenceHub recommendations interests careerGoals major graduationYear university")
        .populate("recommendations.internalElectives.courseId", "title courseCode tags creditHours");

      if (!student) return res.status(404).json({ message: "Student not found" });

      // Fetch system-generated recommendations from the Recommendation collection
      const systemRecs = await Recommendation.find({ studentId })
        .populate("courseId", "title courseCode tags creditHours description")
        .sort({ relevanceScore: -1 });

      // Fetch counselor-modified recommendations
      const counselorRecs = await CounselorRecommendation.find({ studentId })
        .populate("courseId", "title courseCode tags creditHours description")
        .sort({ orderIndex: 1 });

      // Auto-generate strengths/weaknesses from verified skills
      const verifiedSkills = student.aiIntelligenceHub?.verifiedSkills || [];
      const skillGaps = student.aiIntelligenceHub?.skillGapReport?.identifiedGaps || [];
      
      const strengths = verifiedSkills
        .filter(s => s.proficiencyScore >= 70)
        .map(s => ({ skill: s.skillName, score: s.proficiencyScore }))
        .sort((a, b) => b.score - a.score);

      const weaknesses = [
        ...verifiedSkills
          .filter(s => s.proficiencyScore < 70)
          .map(s => ({ skill: s.skillName, score: s.proficiencyScore, source: "assessment" })),
        ...skillGaps.map(g => ({ skill: g, score: null, source: "gap_analysis" }))
      ];

      // Log event
      const { logEvent } = require("../services/auditLogService");
      const studentIdentifier = student.email ? student.email.split("@")[0].toUpperCase() : studentId;
      await logEvent(req.user.id, req.user.role, `Opened student file ${studentIdentifier}`);

      res.status(200).json({
        student,
        systemRecommendations: systemRecs,
        counselorRecommendations: counselorRecs,
        summary: { strengths, weaknesses }
      });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  // ==========================================
  // 3. RECOMMENDATION CONTROL (Feature #2)
  // ==========================================

  /**
   * Approve, modify, add, or remove a recommendation for a student.
   * Creates a CounselorRecommendation record without overwriting the system recommendation.
   */
  updateRecommendation: async (req, res) => {
    try {
      const { studentId, action, courseId, originalRecommendationId, reason, orderIndex, externalCourse } = req.body;

      // Verify student is assigned
      const counselor = await Counselor.findById(req.user.id);
      if (!counselor.assignedStudents.map(id => id.toString()).includes(studentId)) {
        return res.status(403).json({ message: "Student is not assigned to you." });
      }

      const statusMap = {
        APPROVED: "COUNSELOR_APPROVED",
        MODIFIED: "COUNSELOR_MODIFIED",
        ADDED: "COUNSELOR_ADDED",
        REMOVED: "COUNSELOR_REMOVED"
      };

      const rec = await CounselorRecommendation.create({
        studentId,
        counselorId: req.user.id,
        originalRecommendationId: originalRecommendationId || null,
        courseId: courseId || null,
        action,
        status: statusMap[action],
        reason: reason || "",
        orderIndex: orderIndex || 0,
        externalCourse: externalCourse || {}
      });

      // Notify student about the counselor action
      await Notification.create({
        recipient: studentId,
        type: "SYSTEM_UPDATE",
        message: `Your counselor has ${action.toLowerCase()} a course recommendation. Check your roadmap for details.`,
        priority: "MEDIUM",
        metadata: { studentId }
      });

      res.status(201).json({ message: "Recommendation updated", recommendation: rec });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  /**
   * Reorder the student's learning roadmap by updating orderIndex on multiple recs.
   */
  reorderRoadmap: async (req, res) => {
    try {
      const { studentId, orderedIds } = req.body;
      // orderedIds = [{ id: recId, orderIndex: 0 }, { id: recId, orderIndex: 1 }, ...]

      const counselor = await Counselor.findById(req.user.id);
      if (!counselor.assignedStudents.map(id => id.toString()).includes(studentId)) {
        return res.status(403).json({ message: "Student is not assigned to you." });
      }

      const updates = orderedIds.map(item =>
        CounselorRecommendation.findByIdAndUpdate(item.id, { orderIndex: item.orderIndex })
      );

      await Promise.all(updates);

      res.status(200).json({ message: "Roadmap reordered successfully" });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  /**
   * Get the merged roadmap for a student (system recs + counselor overrides).
   */
  getStudentRoadmap: async (req, res) => {
    try {
      const { studentId } = req.params;

      const counselor = await Counselor.findById(req.user.id);
      if (!counselor.assignedStudents.map(id => id.toString()).includes(studentId)) {
        return res.status(403).json({ message: "Student is not assigned to you." });
      }

      const systemRecs = await Recommendation.find({ studentId })
        .populate("courseId", "title courseCode tags creditHours")
        .sort({ relevanceScore: -1 });

      const counselorRecs = await CounselorRecommendation.find({ studentId })
        .populate("courseId", "title courseCode tags creditHours")
        .sort({ orderIndex: 1 });

      res.status(200).json({ systemRecommendations: systemRecs, counselorRecommendations: counselorRecs });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  // ==========================================
  // 4. FEEDBACK / NOTES SYSTEM (Feature #3)
  // ==========================================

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

  /**
   * Add a timestamped note/feedback for a student.
   */
  addNote: async (req, res) => {
    try {
      const { studentId, text, type } = req.body;

      const counselor = await Counselor.findById(req.user.id);
      if (!counselor.assignedStudents.map(id => id.toString()).includes(studentId)) {
        return res.status(403).json({ message: "Student is not assigned to you." });
      }

      const note = await CounselorNote.create({
        studentId,
        counselorId: req.user.id,
        counselorName: counselor.fullName,
        text,
        type: type || "GENERAL"
      });

      // Notify student
      await Notification.create({
        recipient: studentId,
        type: "SYSTEM_UPDATE",
        message: `Your counselor left ${type === "WARNING" ? "a warning" : "feedback"} for you. Check your counselor notes.`,
        priority: type === "WARNING" ? "HIGH" : "LOW",
        metadata: { studentId }
      });

      res.status(201).json({ message: "Note added successfully", note });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  /**
   * Get all notes for a specific student (running log).
   */
  getStudentNotes: async (req, res) => {
    try {
      const { studentId } = req.params;

      const counselor = await Counselor.findById(req.user.id);
      if (!counselor.assignedStudents.map(id => id.toString()).includes(studentId)) {
        return res.status(403).json({ message: "Student is not assigned to you." });
      }

      const notes = await CounselorNote.find({ studentId }).sort({ createdAt: -1 });
      res.status(200).json({ notes });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  // ==========================================
  // 5. COMMUNICATION MODULE (Feature #4)
  // ==========================================

  /**
   * Send a message to a student.
   */
  sendMessage: async (req, res) => {
    try {
      const { studentId, text } = req.body;

      const counselor = await Counselor.findById(req.user.id);
      if (!counselor.assignedStudents.map(id => id.toString()).includes(studentId)) {
        return res.status(403).json({ message: "Student is not assigned to you." });
      }

      const message = await CounselorMessage.create({
        senderId: req.user.id,
        receiverId: studentId,
        senderRole: "COUNSELOR",
        text
      });

      // Notify student
      await Notification.create({
        recipient: studentId,
        type: "SYSTEM_UPDATE",
        message: `New message from your counselor ${counselor.fullName}.`,
        priority: "MEDIUM",
        metadata: { studentId }
      });

      res.status(201).json({ message: "Message sent", data: message });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  /**
   * Get conversation thread between counselor and a specific student.
   */
  getConversation: async (req, res) => {
    try {
      const { studentId } = req.params;
      const counselorId = req.user.id;

      const messages = await CounselorMessage.find({
        $or: [
          { senderId: counselorId, receiverId: studentId },
          { senderId: studentId, receiverId: counselorId }
        ]
      }).sort({ createdAt: 1 });

      // Mark unread messages from student as read
      await CounselorMessage.updateMany(
        { senderId: studentId, receiverId: counselorId, isRead: false },
        { isRead: true }
      );

      res.status(200).json({ messages });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  /**
   * Get all conversations list (latest message per student).
   */
  getConversationsList: async (req, res) => {
    try {
      const counselorId = req.user.id;
      const counselor = await Counselor.findById(counselorId)
        .populate({ path: "assignedStudents", select: "fullName email" });

      const conversations = [];
      for (const student of counselor.assignedStudents) {
        const lastMsg = await CounselorMessage.findOne({
          $or: [
            { senderId: counselorId, receiverId: student._id },
            { senderId: student._id, receiverId: counselorId }
          ]
        }).sort({ createdAt: -1 });

        const unreadCount = await CounselorMessage.countDocuments({
          senderId: student._id,
          receiverId: counselorId,
          isRead: false
        });

        conversations.push({
          student: { _id: student._id, fullName: student.fullName, email: student.email },
          lastMessage: lastMsg,
          unreadCount
        });
      }

      // Sort: unread first, then by last message date
      conversations.sort((a, b) => {
        if (b.unreadCount !== a.unreadCount) return b.unreadCount - a.unreadCount;
        const aDate = a.lastMessage?.createdAt || new Date(0);
        const bDate = b.lastMessage?.createdAt || new Date(0);
        return bDate - aDate;
      });

      res.status(200).json({ conversations });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  // ==========================================
  // 6. INTERVENTION ALERTS & ANALYTICS (Features #5, #6)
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

  /**
   * Feature #5: Analytics — compare performance across assigned students.
   */
  getAnalytics: async (req, res) => {
    try {
      const counselor = await Counselor.findById(req.user.id)
        .populate({
          path: "assignedStudents",
          select: "fullName email academicRepository aiIntelligenceHub interests careerGoals major",
        });

      const AT_RISK_THRESHOLD = 70;

      const studentAnalytics = counselor.assignedStudents.map(student => {
        const verifiedSkills = student.aiIntelligenceHub?.verifiedSkills || [];
        const skillGaps = student.aiIntelligenceHub?.skillGapReport?.identifiedGaps || [];
        const cgpa = student.academicRepository?.cgpa || 0;
        const transcript = student.academicRepository?.transcript || [];
        const completedCourses = transcript.length;
        
        const avgProficiency = verifiedSkills.length > 0
          ? Math.round(verifiedSkills.reduce((s, v) => s + (v.proficiencyScore || 0), 0) / verifiedSkills.length)
          : 0;

        const weakSkills = verifiedSkills.filter(s => s.proficiencyScore < AT_RISK_THRESHOLD);
        const isAtRisk = weakSkills.length > 0 || skillGaps.length >= 3 || cgpa < 2.0;

        return {
          _id: student._id,
          fullName: student.fullName,
          email: student.email,
          major: student.major,
          cgpa,
          completedCourses,
          avgProficiency,
          skillGapsCount: skillGaps.length,
          verifiedSkillsCount: verifiedSkills.length,
          weakSkillsCount: weakSkills.length,
          isAtRisk,
          interests: student.interests || [],
          careerGoals: student.careerGoals || []
        };
      });

      // Sort by risk level (at-risk first), then by average proficiency
      studentAnalytics.sort((a, b) => {
        if (a.isAtRisk !== b.isAtRisk) return a.isAtRisk ? -1 : 1;
        return a.avgProficiency - b.avgProficiency;
      });

      res.status(200).json({
        totalStudents: studentAnalytics.length,
        atRiskCount: studentAnalytics.filter(s => s.isAtRisk).length,
        students: studentAnalytics
      });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  /**
   * Feature #6: Get at-risk students (alert system).
   * Threshold: proficiency score < 70, or >= 3 skill gaps, or CGPA < 2.0.
   */
  getAtRiskStudents: async (req, res) => {
    try {
      const counselor = await Counselor.findById(req.user.id)
        .populate({
          path: "assignedStudents",
          select: "fullName email academicRepository aiIntelligenceHub interests careerGoals major",
        });

      const AT_RISK_THRESHOLD = 70;

      const atRiskStudents = [];
      for (const student of counselor.assignedStudents) {
        const verifiedSkills = student.aiIntelligenceHub?.verifiedSkills || [];
        const skillGaps = student.aiIntelligenceHub?.skillGapReport?.identifiedGaps || [];
        const cgpa = student.academicRepository?.cgpa || 0;

        const weakSkills = verifiedSkills.filter(s => s.proficiencyScore < AT_RISK_THRESHOLD);
        const reasons = [];

        if (weakSkills.length > 0) {
          reasons.push(`Low proficiency in: ${weakSkills.map(s => `${s.skillName} (${s.proficiencyScore}%)`).join(", ")}`);
        }
        if (skillGaps.length >= 3) {
          reasons.push(`${skillGaps.length} identified skill gaps: ${skillGaps.slice(0, 5).join(", ")}`);
        }
        if (cgpa > 0 && cgpa < 2.0) {
          reasons.push(`Low CGPA: ${cgpa.toFixed(2)}`);
        }

        if (reasons.length > 0) {
          atRiskStudents.push({
            _id: student._id,
            fullName: student.fullName,
            email: student.email,
            major: student.major,
            cgpa,
            reasons,
            severity: cgpa < 2.0 || weakSkills.length >= 3 ? "HIGH" : "MEDIUM"
          });
        }
      }

      // Sort by severity (HIGH first)
      atRiskStudents.sort((a, b) => {
        if (a.severity !== b.severity) return a.severity === "HIGH" ? -1 : 1;
        return 0;
      });

      res.status(200).json({
        atRiskCount: atRiskStudents.length,
        students: atRiskStudents
      });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  /**
   * Provides the counselor with a summary of their mentorship impact.
   */
  getMentorshipStats: async (req, res) => {
    try {
      const counselor = await Counselor.findById(req.user.id);
      
      const totalSessions = counselor.mentorshipLogs.length;
      const warningsIssued = counselor.mentorshipLogs.filter(log => log.alignmentWarningSent).length;

      // Get counts from other collections
      const totalNotes = await CounselorNote.countDocuments({ counselorId: req.user.id });
      const totalMessages = await CounselorMessage.countDocuments({ senderId: req.user.id, senderRole: "COUNSELOR" });
      const totalRecActions = await CounselorRecommendation.countDocuments({ counselorId: req.user.id });

      res.status(200).json({
        activeStudents: counselor.assignedStudents.length,
        totalSessions,
        warningsIssued,
        totalNotes,
        totalMessages,
        totalRecActions,
        rating: counselor.ratingAvg
      });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  // ==========================================
  // 7. REPORT GENERATION (Feature #7)
  // ==========================================

  /**
   * Generate a downloadable DOCX report per student.
   * Includes: roadmap, counselor feedback/notes, and performance summary.
   */
  generateReport: async (req, res) => {
    try {
      const { studentId } = req.params;

      const counselor = await Counselor.findById(req.user.id);
      if (!counselor.assignedStudents.map(id => id.toString()).includes(studentId)) {
        return res.status(403).json({ message: "Student is not assigned to you." });
      }

      const student = await Student.findById(studentId)
        .select("fullName email academicRepository aiIntelligenceHub recommendations interests careerGoals major university graduationYear");

      if (!student) return res.status(404).json({ message: "Student not found" });

      const notes = await CounselorNote.find({ studentId }).sort({ createdAt: -1 });
      const counselorRecs = await CounselorRecommendation.find({ studentId })
        .populate("courseId", "title courseCode")
        .sort({ orderIndex: 1 });
      const systemRecs = await Recommendation.find({ studentId })
        .populate("courseId", "title courseCode")
        .sort({ relevanceScore: -1 });

      // Build the DOCX document
      const docx = require("docx");
      const { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, BorderStyle } = docx;

      const verifiedSkills = student.aiIntelligenceHub?.verifiedSkills || [];
      const skillGaps = student.aiIntelligenceHub?.skillGapReport?.identifiedGaps || [];

      const children = [];

      // --- Title ---
      children.push(
        new Paragraph({
          children: [new TextRun({ text: "NexCareer — Student Performance Report", bold: true, size: 32 })],
          heading: HeadingLevel.TITLE,
          spacing: { after: 200 }
        }),
        new Paragraph({
          children: [new TextRun({ text: `Generated on ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}`, italics: true, size: 20, color: "666666" })],
          spacing: { after: 400 }
        })
      );

      // --- Student Info ---
      children.push(
        new Paragraph({ children: [new TextRun({ text: "Student Information", bold: true, size: 28 })], heading: HeadingLevel.HEADING_1, spacing: { before: 300, after: 200 } }),
        new Paragraph({ children: [new TextRun({ text: `Name: `, bold: true }), new TextRun({ text: student.fullName })] }),
        new Paragraph({ children: [new TextRun({ text: `Email: `, bold: true }), new TextRun({ text: student.email })] }),
        new Paragraph({ children: [new TextRun({ text: `University: `, bold: true }), new TextRun({ text: student.university || "FAST-NUCES" })] }),
        new Paragraph({ children: [new TextRun({ text: `Major: `, bold: true }), new TextRun({ text: student.major || "Computer Science" })] }),
        new Paragraph({ children: [new TextRun({ text: `CGPA: `, bold: true }), new TextRun({ text: String(student.academicRepository?.cgpa || "N/A") })] }),
        new Paragraph({ children: [new TextRun({ text: `Semester: `, bold: true }), new TextRun({ text: String(student.academicRepository?.currentSemester || "N/A") })] }),
        new Paragraph({ children: [new TextRun({ text: `Interests: `, bold: true }), new TextRun({ text: (student.interests || []).join(", ") || "None specified" })] }),
        new Paragraph({ children: [new TextRun({ text: `Career Goals: `, bold: true }), new TextRun({ text: (student.careerGoals || []).join(", ") || "None specified" })] })
      );

      // --- Performance Summary ---
      children.push(
        new Paragraph({ children: [new TextRun({ text: "Performance Summary", bold: true, size: 28 })], heading: HeadingLevel.HEADING_1, spacing: { before: 400, after: 200 } })
      );

      if (verifiedSkills.length > 0) {
        children.push(new Paragraph({ children: [new TextRun({ text: "Verified Skills:", bold: true })], spacing: { before: 200 } }));
        verifiedSkills.forEach(s => {
          const status = s.proficiencyScore >= 70 ? "✓ Strong" : "⚠ Needs Improvement";
          children.push(new Paragraph({
            children: [new TextRun({ text: `  • ${s.skillName}: ${s.proficiencyScore}% — ${status}` })],
            spacing: { before: 50 }
          }));
        });
      }

      if (skillGaps.length > 0) {
        children.push(new Paragraph({ children: [new TextRun({ text: "Identified Skill Gaps:", bold: true })], spacing: { before: 200 } }));
        skillGaps.forEach(gap => {
          children.push(new Paragraph({ children: [new TextRun({ text: `  • ${gap}` })] }));
        });
      }

      // --- System Recommendations ---
      children.push(
        new Paragraph({ children: [new TextRun({ text: "System-Generated Recommendations", bold: true, size: 28 })], heading: HeadingLevel.HEADING_1, spacing: { before: 400, after: 200 } })
      );

      if (systemRecs.length === 0) {
        children.push(new Paragraph({ children: [new TextRun({ text: "No system recommendations generated yet.", italics: true })] }));
      } else {
        systemRecs.forEach((rec, i) => {
          const courseTitle = rec.courseId ? `${rec.courseId.courseCode} — ${rec.courseId.title}` : "External course";
          children.push(new Paragraph({
            children: [new TextRun({ text: `${i + 1}. ${courseTitle} (Relevance: ${rec.relevanceScore || "N/A"}%)` })],
            spacing: { before: 100 }
          }));
          if (rec.reason) {
            children.push(new Paragraph({ children: [new TextRun({ text: `   Reason: ${rec.reason}`, italics: true, color: "555555" })] }));
          }
        });
      }

      // --- Counselor Recommendations ---
      children.push(
        new Paragraph({ children: [new TextRun({ text: "Counselor-Modified Roadmap", bold: true, size: 28 })], heading: HeadingLevel.HEADING_1, spacing: { before: 400, after: 200 } })
      );

      if (counselorRecs.length === 0) {
        children.push(new Paragraph({ children: [new TextRun({ text: "No counselor modifications made yet.", italics: true })] }));
      } else {
        counselorRecs.forEach((rec, i) => {
          const courseTitle = rec.courseId ? `${rec.courseId.courseCode} — ${rec.courseId.title}` : (rec.externalCourse?.title || "Custom recommendation");
          children.push(new Paragraph({
            children: [
              new TextRun({ text: `${i + 1}. [${rec.status}] ${courseTitle}` }),
            ],
            spacing: { before: 100 }
          }));
          if (rec.reason) {
            children.push(new Paragraph({ children: [new TextRun({ text: `   Reason: ${rec.reason}`, italics: true, color: "555555" })] }));
          }
        });
      }

      // --- Counselor Notes ---
      children.push(
        new Paragraph({ children: [new TextRun({ text: "Counselor Notes & Feedback", bold: true, size: 28 })], heading: HeadingLevel.HEADING_1, spacing: { before: 400, after: 200 } })
      );

      if (notes.length === 0) {
        children.push(new Paragraph({ children: [new TextRun({ text: "No counselor notes recorded yet.", italics: true })] }));
      } else {
        notes.forEach(note => {
          const dateStr = new Date(note.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
          children.push(new Paragraph({
            children: [
              new TextRun({ text: `[${note.type}] `, bold: true, color: note.type === "WARNING" ? "CC0000" : "333333" }),
              new TextRun({ text: `${dateStr} — ${note.counselorName}`, bold: true }),
            ],
            spacing: { before: 150 }
          }));
          children.push(new Paragraph({ children: [new TextRun({ text: note.text })] }));
        });
      }

      // --- Footer ---
      children.push(
        new Paragraph({
          children: [new TextRun({ text: `Report prepared by: ${counselor.fullName} (${counselor.specialization || "Counselor"})`, italics: true, size: 18, color: "888888" })],
          spacing: { before: 600 }
        })
      );

      const doc = new Document({
        sections: [{ properties: {}, children }]
      });

      const buffer = await Packer.toBuffer(doc);

      const sanitizedName = student.fullName.replace(/[^a-zA-Z0-9]/g, "_");
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
      res.setHeader("Content-Disposition", `attachment; filename=NexCareer_Report_${sanitizedName}.docx`);
      res.send(buffer);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  // ==========================================
  // 8. STUDENT-SIDE READ-ONLY ACCESS (Feature #8)
  // ==========================================

  /**
   * Students can view their own counselor notes (read-only).
   */
  getMyNotes: async (req, res) => {
    try {
      const notes = await CounselorNote.find({ studentId: req.user.id }).sort({ createdAt: -1 });
      res.status(200).json({ notes });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  /**
   * Students can view their conversation with their counselor (read-only view + send).
   */
  getMyMessages: async (req, res) => {
    try {
      const student = await Student.findById(req.user.id);
      if (!student.assignedCounselor) {
        return res.status(200).json({ messages: [], counselor: null });
      }

      const counselorId = student.assignedCounselor;
      const messages = await CounselorMessage.find({
        $or: [
          { senderId: counselorId, receiverId: req.user.id },
          { senderId: req.user.id, receiverId: counselorId }
        ]
      }).sort({ createdAt: 1 });

      // Mark unread messages from counselor as read
      await CounselorMessage.updateMany(
        { senderId: counselorId, receiverId: req.user.id, isRead: false },
        { isRead: true }
      );

      const counselor = await Counselor.findById(counselorId).select("fullName specialization");

      res.status(200).json({ messages, counselor });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  /**
   * Students can send a message to their assigned counselor.
   */
  studentSendMessage: async (req, res) => {
    try {
      const { text } = req.body;
      const student = await Student.findById(req.user.id);

      if (!student.assignedCounselor) {
        return res.status(400).json({ message: "No counselor assigned to you." });
      }

      const message = await CounselorMessage.create({
        senderId: req.user.id,
        receiverId: student.assignedCounselor,
        senderRole: "STUDENT",
        text
      });

      // Notify counselor
      await Notification.create({
        recipient: student.assignedCounselor,
        type: "SYSTEM_UPDATE",
        message: `New message from student ${student.fullName}.`,
        priority: "MEDIUM",
        metadata: { studentId: req.user.id }
      });

      res.status(201).json({ message: "Message sent", data: message });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  /**
   * Students can view their merged roadmap (system + counselor recommendations).
   */
  getMyRoadmap: async (req, res) => {
    try {
      const systemRecs = await Recommendation.find({ studentId: req.user.id })
        .populate("courseId", "title courseCode tags creditHours")
        .sort({ relevanceScore: -1 });

      const counselorRecs = await CounselorRecommendation.find({ studentId: req.user.id })
        .populate("courseId", "title courseCode tags creditHours")
        .sort({ orderIndex: 1 });

      res.status(200).json({ systemRecommendations: systemRecs, counselorRecommendations: counselorRecs });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
};

module.exports = CounselorController;