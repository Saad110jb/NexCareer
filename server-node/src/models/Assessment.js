const mongoose = require("mongoose");

const assessmentSchema = new mongoose.Schema({
  /**
   * SRS Requirement: Technical Domain Tag.
   * Links the test to specific skills identified in the Skill Gap Analysis[cite: 160, 200].
   */
  skillTag: { 
    type: String, 
    required: true,
    index: true,
    trim: true // e.g., "Python", "Docker", "SQL"
  },

  /**
   * Levels allow the AI to refine predictions as the student progresses[cite: 445].
   */
  difficulty: { 
    type: String, 
    enum: ["Beginner", "Intermediate", "Advanced"],
    default: "Beginner"
  },

  /**
   * SRS Requirement: RAG-Generated Content.
   * Questions are dynamically produced by parsing syllabus PDFs or technical documentation[cite: 441, 525].
   */
  questions: [{
    questionText: { type: String, required: true },
    options: { 
      type: [String], 
      validate: [v => v.length >= 2, "Must have at least 2 options"] 
    },
    correctAnswerIndex: { type: Number, required: true },
    
    /**
     * SRS Requirement: Explainable Recommendations (3.2.13).
     * Provides transparency so students understand their mistakes[cite: 165, 220].
     */
    explanation: { type: String, trim: true } 
  }],

  /**
   * Identifies if the test was auto-generated via RAG or manually set by an Admin[cite: 160, 525].
   */
  generationSource: { 
    type: String, 
    enum: ["AI_RAG_ENGINE", "ADMIN_MANUAL"],
    default: "AI_RAG_ENGINE" 
  },

  /**
   * Used to calculate the "Verified Proficiency Score"[cite: 202, 445].
   */
  passingScore: { type: Number, default: 70 }

}, { timestamps: true });

module.exports = mongoose.model("Assessment", assessmentSchema);