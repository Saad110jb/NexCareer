const mongoose = require("mongoose");

/**
 * Counselor Module — Feedback / Notes System (Feature #3)
 * Stores timestamped, attributed notes from counselors about specific students.
 * This is a running log per student — notes are never overwritten.
 */
const counselorNoteSchema = new mongoose.Schema(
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

    counselorName: {
      type: String,
      required: true,
      trim: true,
    },

    text: {
      type: String,
      required: true,
      trim: true,
    },

    type: {
      type: String,
      enum: ["ADVICE", "WARNING", "GENERAL"],
      default: "GENERAL",
    },
  },
  {
    timestamps: true, // createdAt for display, updatedAt for audit
  }
);

module.exports = mongoose.model("CounselorNote", counselorNoteSchema);
