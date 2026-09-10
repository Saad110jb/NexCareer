const mongoose = require("mongoose");

const courseSchema = new mongoose.Schema({
  // --- Core Academic Data ---
  courseCode: { 
    type: String, 
    required: true, 
    unique: true,
    trim: true // e.g., "CS-412" [cite: 392, 468]
  },
  title: { 
    type: String, 
    required: true,
    trim: true 
  },
  creditHours: { 
    type: Number, 
    default: 3,
    min: 1,
    max: 4 
  },
  department: { 
    type: String, 
    default: "Computer Science",
    trim: true 
  },

  // --- Content for AI Analysis ---
  /**
   * SRS Requirement: Raw syllabus text extracted from PDFs[cite: 394, 471].
   * This is used by SBERT to understand what the course actually teaches.
   */
  description: { 
    type: String,
    required: true 
  },

  /**
   * SRS Requirement: Technical Domain Tags[cite: 163, 212].
   * Used for keyword-based filtering and interest matching.
   */
  tags: {
    type: [String],
    default: [], // e.g., ["Machine Learning", "Python", "Data Science"]
  },

  domains: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: "Domain",
    default: []
  }],

  interestTags: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: "Tag",
    default: []
  }],

  // --- AI & Search Integration ---
  /**
   * SRS Requirement: High-dimensional mathematical vector representations[cite: 252].
   * Essential for the Semantic Matching Engine (UC-05).
   */
  syllabusVector: {
    type: [Number], 
    default: undefined,
    index: true // Optimized for MongoDB Atlas Vector Search 
  },

  /**
   * SRS Requirement: Course Status[cite: 385, 468].
   * "Seats Full" or "Not Offered" triggers the "Remedial Safety Net" (Coursera/Udemy)[cite: 38, 450].
   */
  status: { 
    type: String, 
    enum: ["Offered", "Seats Full", "Not Offered"], 
    default: "Offered" 
  },

  // --- Enrollment, Waitlist & Gating Controls ---
  maxCapacity: {
    type: Number,
    default: 50
  },
  enrolledCount: {
    type: Number,
    default: 0
  },
  minCgpa: {
    type: Number,
    default: 2.0
  },
  prerequisiteCourses: [{
    type: String,
    trim: true
  }],
  enrolledStudents: [{
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    studentName: { type: String },
    studentEmail: { type: String },
    enrolledAt: { type: Date, default: Date.now }
  }],
  waitlistStudents: [{
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    studentName: { type: String },
    studentEmail: { type: String },
    requestedAt: { type: Date, default: Date.now }
  }],
  capacityOverrideLogs: [{
    adminId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    adminName: { type: String },
    previousCapacity: { type: Number },
    newCapacity: { type: Number },
    reason: { type: String },
    timestamp: { type: Date, default: Date.now }
  }],

  // --- Governance & Audit ---
  /**
   * Tracks which Admin or Super Admin last updated the syllabus or status[cite: 392, 419].
   */
  lastUpdatedBy: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: "User" 
  }
}, { 
  timestamps: true // Tracks exactly when a syllabus was last refreshed [cite: 466]
});

module.exports = mongoose.model("Course", courseSchema);