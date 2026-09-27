const mongoose = require("mongoose");

/**
 * Counselor Module — Communication / Messaging (Feature #4)
 * Basic messaging between a counselor and a student, scoped per pair.
 */
const counselorMessageSchema = new mongoose.Schema(
  {
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    receiverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    senderRole: {
      type: String,
      enum: ["COUNSELOR", "STUDENT"],
      required: true,
    },

    text: {
      type: String,
      required: true,
      trim: true,
    },

    isRead: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for efficient conversation queries
counselorMessageSchema.index({ senderId: 1, receiverId: 1 });

module.exports = mongoose.model("CounselorMessage", counselorMessageSchema);
