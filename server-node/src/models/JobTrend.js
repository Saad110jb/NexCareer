const mongoose = require("mongoose");

const jobTrendSchema = new mongoose.Schema({
  // --- Basic Job Details ---
  jobTitle: { 
    type: String, 
    required: true, 
    trim: true,
    index: true // Optimized for searches by role (e.g., "DevOps Engineer")
  },
  platform: { 
    type: String, 
    enum: ["LinkedIn", "Rozee.pk", "Indeed", "Upwork"], 
    required: true 
  },
  
  // --- AI-Processed Content (BERT Extraction) ---
  /**
   * SRS Requirement: Competencies extracted from raw HTML via BERT. [cite: 256, 336]
   * These are the "Target Skills" used for the Skill Gap Analysis. [cite: 436]
   */
  requiredSkills: {
    type: [String],
    default: [], // e.g., ["Kubernetes", "Terraform", "CI/CD"]
    index: true 
  },

  /**
   * Helps determine "High Demand" domains. [cite: 159, 197]
   */
  category: {
    type: String,
    enum: ["Software Engineering", "AI & Data Science", "Cloud & DevOps", "Cybersecurity", "Other"],
    default: "Software Engineering"
  },

  // --- Market Metrics ---
  salaryRange: {
    min: { type: Number },
    max: { type: Number },
    currency: { type: String, default: "PKR" }
  },
  
  location: { type: String, trim: true }, // e.g., "Lahore", "Remote"
  
  // --- Scraper Metadata ---
  /**
   * To prevent "Outdated Advice"[cite: 80, 454]. 
   * If data is > 7 days old, a targeted scrape may be triggered[cite: 438].
   */
  postedAt: { type: Date },
  scrapedAt: { type: Date, default: Date.now },
  
  /**
   * Raw description snippet used for secondary NLP verification. [cite: 259, 456]
   */
  rawSnippet: { type: String }
}, { 
  timestamps: true 
});

module.exports = mongoose.model("JobTrend", jobTrendSchema);