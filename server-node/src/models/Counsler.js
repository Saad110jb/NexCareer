const mongoose = require("mongoose");
const User = require("./User");

const counselorSchema = new mongoose.Schema({
  specialization: { type: String, required: true, trim: true }, // e.g. "Career", "CS"
  qualification: { type: String, trim: true },                  // e.g. "MS Psychology"
  yearsExperience: { type: Number, min: 0 },

  bio: { type: String, trim: true },

  // simple availability example
  availableDays: {
    type: [String],
    default: [], // e.g. ["Mon", "Wed"]
  },
  ratingAvg: { type: Number, min: 0, max: 5, default: 0 },
});

module.exports = User.discriminator("COUNSELOR", counselorSchema);