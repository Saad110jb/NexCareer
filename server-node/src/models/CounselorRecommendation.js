const mongoose = require("mongoose");

/**
 * Counselor Module — Recommendation Control (Feature #2)
 * 
 * Stores counselor-level modifications to the system-generated recommendations.
 * The original system recommendations in `Student.recommendations` and the
 * `Recommendation` collection are NEVER overwritten. Counselor changes are stored
 * here and merged on the read path.
 */
const counselorRecommendationSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    counselorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    /**
     * Reference to the original system recommendation (null for counselor-added items).
     */
    originalRecommendationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Recommendation",
      default: null,
    },

    /**
     * The course being recommended/approved/removed.
     */
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      default: null,
    },

    /**
     * What the counselor did with this recommendation.
     */
    action: {
      type: String,
      enum: ["APPROVED", "MODIFIED", "ADDED", "REMOVED"],
      required: true,
    },

    /**
     * Human-readable status for display.
     */
    status: {
      type: String,
      enum: [
        "COUNSELOR_APPROVED",
        "COUNSELOR_MODIFIED",
        "COUNSELOR_ADDED",
        "COUNSELOR_REMOVED",
      ],
      required: true,
    },

    /**
     * Counselor's written justification for the change.
     */
    reason: {
      type: String,
      trim: true,
      default: "",
    },

    /**
     * Position in the student's learning roadmap (for reordering).
     */
    orderIndex: {
      type: Number,
      default: 0,
    },

    /**
     * For counselor-added external course suggestions (not in the Course catalog).
     */
    externalCourse: {
      platform: { type: String, trim: true },
      title: { type: String, trim: true },
      url: { type: String, trim: true },
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("CounselorRecommendation", counselorRecommendationSchema);
