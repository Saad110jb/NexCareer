const mongoose = require("mongoose");
const User = require("./User");

const superAdminSchema = new mongoose.Schema({
  // extra info for super admin
  permissions: {
    type: [String],
    default: ["*"], // full access
  },
  notes: { type: String, trim: true },
});

module.exports = User.discriminator("SUPER_ADMIN", superAdminSchema);