const mongoose = require("mongoose");
const User = require("./User");

const counselorSchema = new mongoose.Schema({
  /**
   * SRS Requirement: Institutional Profile [cite: 135]
   * Representatives are typically FAST-NUCES faculty counselors.
   */
  specialization: { 
    type: String, 
    required: true, 
    trim: true // e.g., "Software Engineering", "AI & Data Science"
  },
  
  qualification: { 
    type: String, 
    trim: true // e.g., "MS Computer Science"
  },

  yearsExperience: { 
    type: Number, 
    min: 0 
  },

  /**
   * SRS Requirement: Mentorship & Guidance (UC-09) 
   * Tracking which students are assigned to this counselor for progress monitoring.
   */
  assignedStudents: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: "User" // Points to Student discriminator documents
  }],

  /**
   * SRS Requirement: Intervention Alerts 
   * Stores records of mentorship sessions or alerts triggered by "at-risk" students.
   */
  mentorshipLogs: [{
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    sessionDate: { type: Date, default: Date.now },
    notes: String,
    alignmentWarningSent: { type: Boolean, default: false } // If student elective choice misaligned
  }],

  /**
   * SRS Requirement: Availability for Guidance [cite: 78, 135]
   * Traditional human counseling is often limited; this helps manage the high volume of students.
   */
  availableDays: {
    type: [String],
    default: [], // e.g., ["Monday", "Wednesday"]
  },

  bio: { type: String, trim: true },
  
  ratingAvg: { 
    type: Number, 
    min: 0, 
    max: 5, 
    default: 0 
  }
});

module.exports = User.discriminator("COUNSELOR", counselorSchema);