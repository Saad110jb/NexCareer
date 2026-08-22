const User = require("../models/User");
const Student = require("../models/Student");
const Course = require("../models/Course");
const JobTrend = require("../models/JobTrend");
const Assessment = require("../models/Assessment");
const Recommendation = require("../models/Recommendation");

const StudentController = {

  // ==========================================
  // 1. PROFILE & ONBOARDING (SRS 3.2.2)
  // ==========================================

  createFullProfile: async (req, res) => {
    try {
      const { 
        university, major, graduationYear, 
        academicRepository, interests, careerGoals 
      } = req.body;

      // avatarUrl will come from the file upload middleware if used
      const avatarUrl = req.file ? req.file.path : req.body.avatarUrl;

      const updatedStudent = await Student.findByIdAndUpdate(
        req.user.id,
        {
          $set: {
            university: university || "FAST-NUCES",
            major: major || "Computer Science",
            graduationYear,
            avatarUrl,
            academicRepository,
            interests,
            careerGoals,
            "aiIntelligenceHub.lastAnalyzed": new Date()
          }
        },
        { new: true, runValidators: true }
      );

      res.status(200).json({ message: "Profile initialized", student: updatedStudent });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  /**
   * NEW: UC-01 Transcript Parsing Hook
   * In Phase 1, this just saves the file path. 
   * In Phase 2, this will trigger the NLP/OCR engine.
   */
  uploadTranscript: async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ message: "Please upload a PDF transcript" });
      
      // Update student record with transcript path
      await Student.findByIdAndUpdate(req.user.id, {
        "academicRepository.transcriptPath": req.file.path 
      });

      res.status(200).json({ 
        message: "Transcript uploaded. AI parsing will be available in Phase 2.",
        filePath: req.file.path 
      });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  // ==========================================
  // 2. SKILL GAP & MARKET TRENDS (SRS 3.2.6, 3.2.7)
  // ==========================================

  generateSkillGapReport: async (req, res) => {
    try {
      const student = await Student.findById(req.user.id);
      
      // Filter market trends by student career goals
      const trends = await JobTrend.find({
        jobTitle: { $in: student.careerGoals.map(g => new RegExp(g, "i")) }
      });

      const marketSkills = [...new Set(trends.flatMap(t => t.requiredSkills))];
      const studentSkills = student.aiIntelligenceHub.verifiedSkills.map(s => s.skillName);
      
      const identifiedGaps = marketSkills.filter(skill => !studentSkills.includes(skill));
      const marketRelevanceScore = marketSkills.length > 0 
        ? ((studentSkills.length / marketSkills.length) * 100).toFixed(1) 
        : 0;

      student.aiIntelligenceHub.skillGapReport = {
        identifiedGaps,
        marketRelevanceScore,
        lastAnalyzed: new Date()
      };

      await student.save();
      res.status(200).json(student.aiIntelligenceHub.skillGapReport);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  // ==========================================
  // 3. ASSESSMENTS (SRS 3.2.8)
  // ==========================================

  getGapAssessments: async (req, res) => {
    try {
      const student = await Student.findById(req.user.id);
      const gaps = student.aiIntelligenceHub.skillGapReport.identifiedGaps;

      // Finds assessments matching the student's missing skills
      const quizzes = await Assessment.find({
        skillTag: { $in: gaps }
      }).select("-questions.correctAnswerIndex");

      res.status(200).json(quizzes);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  submitQuiz: async (req, res) => {
    try {
      const { assessmentId, answers } = req.body;
      const assessment = await Assessment.findById(assessmentId);
      
      let correct = 0;
      assessment.questions.forEach((q, i) => {
        if (q.correctAnswerIndex === answers[i]) correct++;
      });

      const score = (correct / assessment.questions.length) * 100;
      const passed = score >= assessment.passingScore;

      if (passed) {
        await Student.findByIdAndUpdate(req.user.id, {
          $push: {
            "aiIntelligenceHub.verifiedSkills": {
              skillName: assessment.skillTag,
              proficiencyScore: score,
              verifiedAt: new Date()
            }
          }
        });
      }

      res.status(200).json({ score, passed, explanation: "Review your answers in the dashboard." });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  // ==========================================
  // 4. INTELLIGENCE DASHBOARD (SRS 3.2.3, 3.2.9, 3.2.12)
  // ==========================================

  /**
   * NEW: UC-03 Predict Career Paths via Python XGBoost API
   */
  predictCareerPaths: async (req, res) => {
    try {
      const student = await Student.findById(req.user.id);
      if (!student) return res.status(404).json({ message: "Student not found" });

      const payload = {
        cgpa: student.academicRepository?.cgpa || 3.5,
        semester: student.academicRepository?.currentSemester || 6,
        major: student.major || "Computer Science",
        interests: student.interests || [],
        careerGoals: student.careerGoals || [],
        verifiedSkills: student.aiIntelligenceHub?.verifiedSkills || []
      };

      try {
        const axios = require("axios");
        const aiRes = await axios.post("http://127.0.0.1:8000/api/predict-career", payload, { timeout: 5000 });

        if (aiRes.data && aiRes.data.predictions) {
          student.aiIntelligenceHub.careerPredictions = aiRes.data.predictions;
          await student.save();
          return res.status(200).json({
            message: "Career predictions updated using trained XGBoost model.",
            careerPredictions: student.aiIntelligenceHub.careerPredictions
          });
        }
      } catch (aiErr) {
        console.warn("[StudentController] Python XGBoost service call failed/offline. Falling back to saved profile predictions:", aiErr.message);
      }

      res.status(200).json({
        message: "Retrieved existing career predictions.",
        careerPredictions: student.aiIntelligenceHub.careerPredictions
      });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  /**
   * NEW: UC-03 & UC-05 Recommendation Sync via Python SBERT API
   */
  refreshRecommendations: async (req, res) => {
    try {
      const student = await Student.findById(req.user.id)
        .populate("recommendations.internalElectives.courseId");

      const courses = await Course.find({ isOffered: true });
      const gaps = student.aiIntelligenceHub?.skillGapReport?.identifiedGaps || student.interests || ["Software Engineering"];

      const payload = {
        skillGaps: gaps,
        courses: courses.map(c => ({
          courseId: c._id.toString(),
          courseCode: c.code,
          title: c.title,
          description: c.description || "",
          tags: c.tags || []
        }))
      };

      try {
        const axios = require("axios");
        const aiRes = await axios.post("http://127.0.0.1:8000/api/recommend-electives", payload, { timeout: 5000 });

        if (aiRes.data && aiRes.data.recommendations) {
          const sbertRecs = aiRes.data.recommendations.map(r => ({
            courseId: r.courseId,
            relevanceScore: r.relevanceScore,
            reason: r.reason
          }));

          student.recommendations.internalElectives = sbertRecs;
          await student.save();
        }
      } catch (aiErr) {
        console.warn("[StudentController] Python SBERT service call failed/offline. Returning existing recommendations:", aiErr.message);
      }

      res.status(200).json({
        message: "Recommendations synchronized with your latest profile.",
        recommendations: student.recommendations
      });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  getDashboard: async (req, res) => {
    try {
      const student = await Student.findById(req.user.id)
        .populate("recommendations.internalElectives.courseId");

      res.status(200).json({
        profile: {
          name: student.fullName,
          cgpa: student.academicRepository.cgpa,
          avatar: student.avatarUrl,
          semester: student.academicRepository.currentSemester
        },
        careerGPS: {
          predictions: student.aiIntelligenceHub.careerPredictions,
          skillGaps: student.aiIntelligenceHub.skillGapReport,
          verifiedSkills: student.aiIntelligenceHub.verifiedSkills
        },
        recommendations: student.recommendations
      });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
};

module.exports = StudentController;