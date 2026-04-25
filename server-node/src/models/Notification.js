const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    /**
     * SRS Requirement: Recipient Identification
     * Points to the specific User (Student, Admin, Counselor, or Super Admin).
     */
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    /**
     * SRS Requirement: Notification Types 
     * Categorizes alerts based on system features.
     */
    type: {
      type: String,
      enum: [
        "ELECTIVE_MATCH",      // Alert for new SBERT recommendations 
        "SKILL_GAP_ALERT",     // Warning about missing market-ready skills 
        "ASSESSMENT_READY",    // Alert when a new AI-generated quiz is available 
        "INTERVENTION_NEEDED", // Sent to Counselors for "at-risk" students [cite: 327]
        "SYSTEM_UPDATE",       // General administrative alerts 
      ],
      required: true,
    },

    /**
     * SRS Requirement: Alert Content 
     * The actual text displayed to the user.
     */
    message: {
      type: String,
      required: true,
      trim: true,
    },

    /**
     * Actionable Metadata
     * Allows the user to click the notification and go directly to the relevant page.
     */
    metadata: {
      studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      courseId: { type: mongoose.Schema.Types.ObjectId, ref: "Course" },
      assessmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Assessment" },
      link: { type: String }, // e.g., "/student/assessments"
    },

    /**
     * Status Tracking
     * Essential for the "Personalized Dashboard" to show unread counts[cite: 161, 204].
     */
    isRead: {
      type: Boolean,
      default: false,
    },

    priority: {
      type: String,
      enum: ["LOW", "MEDIUM", "HIGH"],
      default: "LOW",
    },
  },
  {
    timestamps: true, // Automatically manages createdAt for "last 24 hour" filters
  }
);

module.exports = mongoose.model("Notification", notificationSchema);