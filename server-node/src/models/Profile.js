const mongoose = require("mongoose");

const parsedCourseSchema = new mongoose.Schema({
  name: { type: String, required: true },
  grade: { type: String, required: true },
  courseCode: { type: String, default: "" }
}, { _id: false });

const profileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true
    },
    academicDetails: {
      university: {
        type: String,
        trim: true,
        default: ""
      },
      major: {
        type: String,
        trim: true,
        default: ""
      },
      gpa: {
        type: Number,
        min: 0.0,
        max: 4.0,
        default: 0.0
      }
    },
    skills: {
      type: [String],
      default: []
    },
    interests: {
      type: [String],
      default: []
    },
    rawInputText: {
      type: String,
      default: ""
    },
    transcriptUrl: {
      type: String,
      default: ""
    },
    parsedCourses: {
      type: [parsedCourseSchema],
      default: []
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("Profile", profileSchema);
