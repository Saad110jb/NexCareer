const express = require("express");
const router = express.Router();
const CounselorController = require("../Controller/CounselarController");
const { verifyToken } = require("../Middleware/authMiddleware");
const { authorizeCounselor, authorizeStudent } = require("../Middleware/roleMiddleware");

// ==========================================
// COUNSELOR-ONLY ROUTES
// ==========================================
// All routes below require: valid JWT + COUNSELOR role

// Profile management
router.put("/profile", verifyToken, authorizeCounselor, CounselorController.updateCounselorProfile);

// Dashboard stats
router.get("/stats", verifyToken, authorizeCounselor, CounselorController.getMentorshipStats);

// Feature #1: Student Profile Viewer
router.get("/students", verifyToken, authorizeCounselor, CounselorController.getAssignedStudents);
router.get("/students/:studentId/detail", verifyToken, authorizeCounselor, CounselorController.getStudentDetail);
router.get("/students/:studentId/intelligence", verifyToken, authorizeCounselor, CounselorController.getStudentIntelligence);

// Feature #2: Recommendation Control
router.post("/recommendation", verifyToken, authorizeCounselor, CounselorController.updateRecommendation);
router.put("/recommendation/reorder", verifyToken, authorizeCounselor, CounselorController.reorderRoadmap);
router.get("/students/:studentId/roadmap", verifyToken, authorizeCounselor, CounselorController.getStudentRoadmap);

// Feature #3: Feedback / Notes
router.post("/mentorship/log", verifyToken, authorizeCounselor, CounselorController.logMentorshipSession);
router.post("/notes", verifyToken, authorizeCounselor, CounselorController.addNote);
router.get("/students/:studentId/notes", verifyToken, authorizeCounselor, CounselorController.getStudentNotes);

// Feature #4: Messaging
router.post("/messages", verifyToken, authorizeCounselor, CounselorController.sendMessage);
router.get("/messages/:studentId", verifyToken, authorizeCounselor, CounselorController.getConversation);
router.get("/conversations", verifyToken, authorizeCounselor, CounselorController.getConversationsList);

// Feature #5: Analytics
router.get("/analytics", verifyToken, authorizeCounselor, CounselorController.getAnalytics);

// Feature #6: Alerts
router.get("/alerts", verifyToken, authorizeCounselor, CounselorController.getAtRiskStudents);

// Feature #7: Report Generation
router.get("/students/:studentId/report", verifyToken, authorizeCounselor, CounselorController.generateReport);

// ==========================================
// STUDENT-ONLY ROUTES (Read-Only Access)
// ==========================================
// Feature #8: Students can view their own counselor data

router.get("/my/notes", verifyToken, authorizeStudent, CounselorController.getMyNotes);
router.get("/my/messages", verifyToken, authorizeStudent, CounselorController.getMyMessages);
router.post("/my/messages", verifyToken, authorizeStudent, CounselorController.studentSendMessage);
router.get("/my/roadmap", verifyToken, authorizeStudent, CounselorController.getMyRoadmap);

module.exports = router;
