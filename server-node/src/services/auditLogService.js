const AuditLog = require("../models/AuditLog");

/**
 * Log an administrative action to the AuditLog database collection.
 * @param {string} actorRef - ObjectId referencing the user.
 * @param {string} actorRole - String enum matching ['SUPER_ADMIN', 'ADMIN', 'COUNSELOR', 'STUDENT'].
 * @param {string} eventDescription - Precise summary of the operation.
 * @returns {Promise<Object>} The created AuditLog document.
 */
const logEvent = async (actorRef, actorRole, eventDescription) => {
  try {
    // Normalize role string (e.g. 'superadmin' -> 'SUPER_ADMIN')
    let normalizedRole = actorRole;
    if (actorRole === "superadmin") {
      normalizedRole = "SUPER_ADMIN";
    }

    // Ensure normalized role fits the Mongoose Enum
    if (!["SUPER_ADMIN", "ADMIN", "COUNSELOR", "STUDENT"].includes(normalizedRole)) {
      normalizedRole = "ADMIN"; // Default fallback
    }

    const auditEntry = new AuditLog({
      actorRef,
      actorRole: normalizedRole,
      eventDescription: eventDescription.trim()
    });

    const savedLog = await auditEntry.save();

    // Trigger Notification for Super Admins
    try {
      const User = require("../models/User");
      const Notification = require("../models/Notification");
      const superAdmins = await User.find({ role: "SUPER_ADMIN" });
      
      for (const sa of superAdmins) {
        const settings = sa.notificationSettings || {};
        const alertsEnabled = settings.AUDIT_ALERTS !== false; // Default true
        if (alertsEnabled) {
          const message = `[Audit Alert] Actor role ${normalizedRole} performed: "${eventDescription.trim()}"`;
          await Notification.create({
            recipient: sa._id,
            type: "SYSTEM_UPDATE",
            message,
            priority: "MEDIUM"
          });
          console.log(`[Backend Notification Dispatch] Recipient: ${sa.email} (SUPER_ADMIN), Msg: "${message}"`);
        }
      }
    } catch (notifErr) {
      console.error("[AuditLogService] Failed to dispatch superadmin alerts:", notifErr.message);
    }

    return savedLog;
  } catch (error) {
    console.error("[AuditLogService] Failed to save audit log:", error.message);
  }
};

module.exports = {
  logEvent
};
