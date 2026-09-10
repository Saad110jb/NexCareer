const mongoose = require("mongoose");

const systemConfigSchema = new mongoose.Schema({
  key: {
    type: String,
    default: "default",
    unique: true
  },
  AI_CHAT: {
    type: Boolean,
    default: true,
    required: true
  },
  ASSESSMENT_LAB: {
    type: Boolean,
    default: true,
    required: true
  },
  EXTERNAL_COURSES: {
    type: Boolean,
    default: true,
    required: true
  },
  PAYMENTS: {
    type: Boolean,
    default: false,
    required: true
  },
  JWT_SALT_VERSION: {
    type: Number,
    default: 1,
    required: true
  },
  maxElectiveCap: {
    type: Number,
    default: 2
  },
  domainAllowlist: [{
    type: String,
    default: ["nu.edu.pk", "fast.edu.pk"]
  }],
  rbacRules: {
    type: Object,
    default: {
      STUDENT: { canEnroll: true, canWithdraw: true, maxElectives: 2 },
      COUNSELOR: { canViewAnalytics: true, canIntervene: true },
      ADMIN: { canManageCourses: true, canExportRoster: true, canOverrideCapacity: false },
      HEAD_ADMIN: { canManageCourses: true, canExportRoster: true, canOverrideCapacity: true, canManageUsers: true }
    }
  }
}, {
  timestamps: true
});

module.exports = mongoose.model("SystemConfig", systemConfigSchema);
