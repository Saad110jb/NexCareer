const mongoose = require("mongoose");
const User = require("./User");

const studentSchema = new mongoose.Schema({
  university: { type: String, trim: true },
  major: { type: String, trim: true },
  graduationYear: { type: Number, min: 1950, max: 2100 },

  interests: { type: [String], default: [] },

  // optional: assign a counselor (points to a User doc whose role is COUNSELOR)
  assignedCounselor: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
});

module.exports = User.discriminator("STUDENT", studentSchema);