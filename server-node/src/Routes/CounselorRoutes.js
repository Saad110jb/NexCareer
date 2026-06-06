const express = require("express");
const router = express.Router();
const CounselorController = require("../Controller/CounselarController");
const { verifyToken } = require("../Middleware/authMiddleware");
const { authorizeCounselor } = require("../Middleware/roleMiddleware");

// Protect all routes under this router
router.use(verifyToken, authorizeCounselor);

router.put("/profile", CounselorController.updateCounselorProfile);
router.get("/students", CounselorController.getAssignedStudents);
router.post("/mentorship/log", CounselorController.logMentorshipSession);
router.get("/students/:studentId/intelligence", CounselorController.getStudentIntelligence);
router.get("/stats", CounselorController.getMentorshipStats);

module.exports = router;
