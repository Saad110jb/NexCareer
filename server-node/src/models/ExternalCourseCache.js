const mongoose = require("mongoose");

const externalCourseCacheSchema = new mongoose.Schema(
  {
    platform: {
      type: String,
      enum: ["Coursera", "Udemy", "edX"],
      required: true
    },
    externalId: {
      type: String,
      required: true
      // unique constraint is now handled by the compound index below
    },
    title: {
      type: String,
      required: true,
      trim: true
    },
    description: {
      type: String,
      default: ""
    },
    matchedSkills: [{
      type: String,
      lowercase: true,
      trim: true
    }],
    enrollmentLink: {
      type: String,
      required: true
    },
    imageUrl: {
      type: String,
      default: ""
    },
    rating: {
      type: Number,
      default: 0
    },
    numStudents: {
      type: Number,
      default: 0
    },
    lastSyncedAt: {
      type: Date,
      default: Date.now
    },
    createdAt: {
      type: Date,
      default: Date.now,
      expires: "7d"
    }
  },
  {
    timestamps: true
  }
);

// Compound unique index: same externalId can exist on different platforms
externalCourseCacheSchema.index({ platform: 1, externalId: 1 }, { unique: true });

// Text index for keyword search within cached entries
externalCourseCacheSchema.index({ title: "text", description: "text", matchedSkills: "text" });

module.exports = mongoose.model("ExternalCourseCache", externalCourseCacheSchema);
