const mongoose = require("mongoose");
const User = require("./User");

const adminSchema = new mongoose.Schema({
  department: { type: String, trim: true },
  permissions: {
    type: [String],
    default: [
      "MANAGE_COUNSELORS",
      "MANAGE_STUDENTS",
      "VIEW_REPORTS",
    ],
  },
});

module.exports = User.discriminator("ADMIN", adminSchema);