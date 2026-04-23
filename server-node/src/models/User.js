const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },

    // Store HASHED password (bcrypt hash), never plain password
    passwordHash: { type: String, required: true },

    phone: { type: String, trim: true },
    avatarUrl: { type: String, trim: true },

    isActive: { type: Boolean, default: true },
    lastLoginAt: { type: Date },
  },
  {
    timestamps: true,
    discriminatorKey: "role", // this will store role in the document
    collection: "users",
  }
);

module.exports = mongoose.model("User", userSchema);