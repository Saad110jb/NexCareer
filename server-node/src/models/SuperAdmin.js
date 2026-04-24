const mongoose = require("mongoose");
const User = require("./User");

const superAdminSchema = new mongoose.Schema({
  /**
   * SRS Requirement: Institutional Governance (UC-17) [cite: 419, 500]
   * Manages which universities are active on the platform and their specific settings.
   */
  universityManagement: {
    authorizedUniversities: [{
      name: { type: String, default: "FAST-NUCES" }, // 
      domain: { type: String, default: "nu.edu.pk" }, // [cite: 495, 1185]
      isActive: { type: Boolean, default: true },
      addedAt: { type: Date, default: Date.now }
    }],
    // SRS Requirement: Whitelist for official email pre-authorization [cite: 419, 500]
    whitelistedEmails: [{
      email: { type: String, required: true },
      roleAssigned: { 
        type: String, 
        enum: ["STUDENT", "COUNSELOR", "ADMIN"] 
      },
      isRegistered: { type: Boolean, default: false }
    }]
  },

  /**
   * SRS Requirement: System Governance & Permissions [cite: 147]
   */
  permissions: {
    type: [String],
    default: [
      "TRIGGER_RETRAINING", // [cite: 402]
      "MANAGE_SCRAPERS",    // [cite: 410]
      "MONITOR_AI_ACCURACY", // [cite: 412]
      "MANAGE_UNIVERSITIES", // [cite: 419, 500]
      "SYSTEM_MAINTENANCE"
    ], 
  },

  aiModelGovernance: {
    lastRetrainingCycle: { type: Date }, // [cite: 408]
    activeModels: {
      xgboost: { status: String, accuracy: Number }, // [cite: 91, 119]
      bert: { status: String, precision: Number }    // [cite: 91, 256]
    },
    driftAlerts: [{
      modelName: String,
      detectedAt: { type: Date, default: Date.now },
      severity: String // [cite: 485]
    }]
  },

  scraperConfig: {
    frequency: { type: String, default: "Weekly" }, // [cite: 410]
    lastScrapeStatus: String,
    targetPlatforms: { 
      type: [String], 
      default: ["LinkedIn", "Rozee.pk", "Upwork"] // [cite: 92, 159]
    }
  },

  notes: { type: String, trim: true },
});

module.exports = User.discriminator("SUPER_ADMIN", superAdminSchema);