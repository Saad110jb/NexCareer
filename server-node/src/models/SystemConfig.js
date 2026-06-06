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
  }
}, {
  timestamps: true
});

module.exports = mongoose.model("SystemConfig", systemConfigSchema);
