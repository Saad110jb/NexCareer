const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    fullName: { 
      type: String, 
      required: true, 
      trim: true 
    },
    
    /**
     * SRS Requirement: Authenticate via official university email (nu.edu.pk).
     * This ensures academic integrity and institutional security[cite: 495, 502].
     */
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
      validate: {
        validator: function(v) {
          // Super Admin can bypass domain check for system maintenance[cite: 497].
          if (this.role === "SUPER_ADMIN") return true;
          return /^[a-zA-Z0-9._%+-]+@([a-zA-Z0-9-]+\.)*nu\.edu\.pk$/.test(v);
        },
        message: props => `${props.value} is not a valid university email!`
      }
    },

    passwordHash: { 
      type: String, 
      required: true 
    },

    /**
     * SRS Requirement: Role-Based Access Control (RBAC)[cite: 306, 417].
     * The system grants access to specific dashboards based on this role.
     */
    isActive: { 
      type: Boolean, 
      default: true 
    },
    isApproved: {
      type: Boolean,
      default: false
    },
    isHeadAdmin: {
      type: Boolean,
      default: false
    },
    tempPassword: {
      type: String
    },

    lastLoginAt: { 
      type: Date 
    },

    // To track account locking after multiple failed attempts [cite: 497]
    loginAttempts: { 
      type: Number, 
      default: 0 
    },
    lockUntil: { 
      type: Date 
    },
    notificationSettings: {
      AUDIT_ALERTS: { type: Boolean, default: true },
      NEW_ELECTIVES: { type: Boolean, default: true },
      ASSESSMENT_ALERTS: { type: Boolean, default: true },
      COUNSELOR_ALERTS: { type: Boolean, default: true },
      SYSTEM_ALERTS: { type: Boolean, default: true }
    }
  },
  {
    timestamps: true,
    discriminatorKey: "role", // Stores "STUDENT", "ADMIN", "SUPER_ADMIN", or "COUNSELOR" [cite: 417, 495]
    collection: "users",
  }
);

module.exports = mongoose.model("User", userSchema);