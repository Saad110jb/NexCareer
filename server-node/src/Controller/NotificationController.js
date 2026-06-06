const Notification = require("../models/Notification");

/**
 * Controller for managing user notifications.
 */
const NotificationController = {
  /**
   * Fetch all notifications for the logged-in user.
   * Supports text search and read-only filters.
   */
  getNotifications: async (req, res) => {
    try {
      const userId = req.user.id || req.user._id;
      const { search, unreadOnly } = req.query;

      const filter = { recipient: userId };

      if (unreadOnly === "true") {
        filter.isRead = false;
      }

      if (search && search.trim() !== "") {
        filter.message = { $regex: search.trim(), $options: "i" };
      }

      const list = await Notification.find(filter)
        .sort({ createdAt: -1 })
        .limit(100);

      res.status(200).json(list);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch notifications: " + error.message });
    }
  },

  /**
   * Mark a specific notification as read.
   */
  markAsRead: async (req, res) => {
    try {
      const userId = req.user.id || req.user._id;
      const { id } = req.params;

      const notification = await Notification.findOneAndUpdate(
        { _id: id, recipient: userId },
        { $set: { isRead: true } },
        { new: true }
      );

      if (!notification) {
        return res.status(404).json({ message: "Notification not found or access denied." });
      }

      res.status(200).json({ success: true, notification });
    } catch (error) {
      res.status(500).json({ message: "Failed to update notification: " + error.message });
    }
  },

  /**
   * Mark all notifications for the user as read.
   */
  markAllAsRead: async (req, res) => {
    try {
      const userId = req.user.id || req.user._id;

      await Notification.updateMany(
        { recipient: userId, isRead: false },
        { $set: { isRead: true } }
      );

      res.status(200).json({ success: true, message: "All notifications marked as read." });
    } catch (error) {
      res.status(500).json({ message: "Failed to update notifications: " + error.message });
    }
  }
};

module.exports = NotificationController;
