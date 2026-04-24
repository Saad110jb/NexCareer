const mongoose = require("mongoose");
const User = require("./User");

const adminSchema = new mongoose.Schema({
  /**
   * SRS Requirement: Departmental Focus [cite: 135]
   * Admins are typically FAST-NUCES Academics Office members tied to a specific department.
   */
  department: { 
    type: String, 
    required: true, 
    default: "Computer Science",
    trim: true 
  },

  /**
   * SRS Requirement: Expanded Permissions [cite: 147, 162]
   * Admins manage the internal data that the AI uses for semantic matching.
   */
  permissions: {
    type: [String],
    default: [
      "MANAGE_COUNSELORS",      // [cite: 147]
      "MANAGE_STUDENTS",        // [cite: 147]
      "MANAGE_COURSE_CATALOG",  // [cite: 162]
      "UPLOAD_SYLLABUS",        // [cite: 394]
      "VIEW_ANALYTICS",         // [cite: 166]
      "MANAGE_WHITELIST"        // [cite: 419, 500]
    ],
  },

  /**
   * SRS Requirement: Course Management Tracking [cite: 468]
   * Tracks the Admin's activity within the Master Course Catalog.
   */
  managedResources: {
    lastCatalogUpdate: { type: Date },
    totalCoursesManaged: { type: Number, default: 0 },
    // Tracks PDFs uploaded for RAG processing [cite: 471]
    uploadedSyllabusCount: { type: Number, default: 0 }
  },

  /**
   * SRS Requirement: University Access Control (UC-17) [cite: 419, 500]
   * Admins can pre-authorize students by whitelisting their university emails.
   */
  universityAccess: {
    canApproveSignups: { type: Boolean, default: true },
    managedWhitelist: [{
      studentId: String, // e.g., 22F-3411
      email: String,
      isApproved: { type: Boolean, default: false }
    }]
  }
});

module.exports = User.discriminator("ADMIN", adminSchema);