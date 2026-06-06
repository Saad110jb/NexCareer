const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema({
  actorRef: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  actorRole: {
    type: String,
    enum: ['SUPER_ADMIN', 'ADMIN', 'COUNSELOR', 'STUDENT'],
    required: true
  },
  eventDescription: {
    type: String,
    required: true,
    trim: true
  }
}, {
  timestamps: true
});

module.exports = mongoose.model("AuditLog", auditLogSchema);
