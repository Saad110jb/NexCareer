const mongoose = require("mongoose");

const recommendationSchema = new mongoose.Schema({
  // --- Target Identification ---
  studentId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: "User", 
    required: true,
    index: true 
  },

  // --- Source of the Suggestion ---
  /**
   * SRS Requirement: Link to the Master Course Catalog[cite: 392, 466].
   */
  courseId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: "Course" 
  },

  // --- AI Intelligence Hub Data ---
  /**
   * SRS Requirement: Relevance Score computed via SBERT (Cosine Similarity)[cite: 182, 217].
   */
  relevanceScore: { 
    type: Number, 
    min: 0, 
    max: 100 
  },

  /**
   * SRS Requirement: Explainable Recommendations.
   * The AI text describing WHY this course bridges a specific skill gap.
   */
  reason: { 
    type: String, 
    trim: true // e.g., "This course covers Docker, which is a gap in your DevOps path."
  },

  /**
   * SRS Requirement: Remedial Safety Net Trigger[cite: 38, 156, 385].
   * If university seats are full, this marks the recommendation for external search.
   */
  isExternalFallback: { 
    type: Boolean, 
    default: false 
  },

  externalSource: {
    platform: { type: String }, // e.g., "Coursera", "Udemy" [cite: 38]
    url: { type: String }
  }

}, { timestamps: true });

module.exports = mongoose.model("Recommendation", recommendationSchema);