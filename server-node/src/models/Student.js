const mongoose = require("mongoose");
const User = require("./User");

const studentSchema = new mongoose.Schema({
  // --- Basic Profile Info ---
  // Defaulting to FAST-NUCES as per institutional scope [cite: 135]
  university: { type: String, default: "FAST-NUCES", trim: true }, 
  // Targeted toward CS/Software Engineering students [cite: 107]
  major: { type: String, default: "Computer Science", trim: true }, 
  graduationYear: { type: Number, min: 1950, max: 2100 },
  
  // Profile Photo field for personalized dashboard [cite: 161]
  avatarUrl: { type: String, trim: true }, 

  // --- Smart Academic Profile (UC-01) ---
  academicRepository: {
    // Foundation for AI analysis [cite: 354]
    cgpa: { type: Number, min: 0.0, max: 4.0, required: false }, 
    currentSemester: { type: Number, required: false }, 
    // Data extracted from PDF transcript uploads via NLP [cite: 424]
    transcript: [{
      courseCode: String,
      title: String,
      gradePoint: Number,
      letterGrade: String,
      creditHours: { type: Number, default: 3 }
    }]
  },

  // --- Goals & Interests (UC-02) ---
  // Qualities processed via NLP to auto-tag technical domains [cite: 366]
  interests: { type: [String], default: [] }, 
  // Qualitative career goals for personalized roadmap [cite: 154]
  careerGoals: { type: [String], default: [] }, 

  // --- AI Intelligence Hub (The "Career GPS") ---
  aiIntelligenceHub: {
    // Top 3 predicted paths from XGBoost model [cite: 376]
    careerPredictions: [{
      rank: { type: Number },
      path: { type: String },
      confidenceScore: { type: Number },
      modelUsed: { type: String, default: "XGBoost" }
    }],

    // Results from Skill Gap Analysis (UC-04) comparing student vs market [cite: 378]
    skillGapReport: {
      // Pinpointing specific missing competencies [cite: 436]
      identifiedGaps: [String], 
      marketRelevanceScore: Number,
      lastAnalyzed: Date
    },

    // Results from Auto-Graded Assessments to verify proficiency (UC-06) [cite: 382]
    verifiedSkills: [{
      skillName: String,
      proficiencyScore: Number,
      verifiedAt: { type: Date, default: Date.now }
    }]
  },

  // --- Mentorship & Recommendations ---
  // Points to a Counselor/Faculty advisor for tracking [cite: 389]
  assignedCounselor: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  
  // Recommendations logic (UC-05 & UC-07) [cite: 380, 385]
  recommendations: {
    internalElectives: [{
      courseId: { type: mongoose.Schema.Types.ObjectId, ref: "Course" },
      relevanceScore: Number,
      // Explainable AI requirement to build user trust [cite: 165, 220]
      reason: String 
    }],
    externalCertifications: [{
      // Remedial Safety Net using Coursera/Udemy [cite: 38, 94]
      platform: { type: String }, 
      title: String,
      url: String
    }]
  }
});

module.exports = User.discriminator("STUDENT", studentSchema);