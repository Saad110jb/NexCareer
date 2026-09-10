const express = require("express");
const router = express.Router();
const NotificationController = require("../Controller/NotificationController");
const { protect } = require("../Middleware/protectMiddleware");

// Retrieve notifications for the logged-in user (with search and status filters)
router.get("/", protect, NotificationController.getNotifications);

// Mark a specific notification as read
router.put("/:id/read", protect, NotificationController.markAsRead);

// Mark all notifications for the user as read
router.post("/read-all", protect, NotificationController.markAllAsRead);

// Broadcast a system alert to users (Admins & Head Admins)
router.post("/broadcast", protect, NotificationController.broadcastSystemAlert);

module.exports = router;
