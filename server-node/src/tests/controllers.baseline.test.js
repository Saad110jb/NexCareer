const mongoose = require("mongoose");
const AdminController = require("../Controller/AdminController");
const StudentController = require("../Controller/StudentController");
const CounselorController = require("../Controller/CounselarController");
const SuperAdminController = require("../Controller/SuperAdminController");
const User = require("../models/User");

// Ensure Discriminators are registered
require("../models/Student");
require("../models/Admin");
require("../models/Counsler");
require("../models/SuperAdmin");

// Load ENV
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

describe("Baseline Tests for All Controllers", () => {
  jest.setTimeout(30000);
  let adminId, studentId, counselorId, superAdminId;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGO_URI);
    }
    await User.deleteMany({});
    
    const usersCollection = mongoose.connection.collection('users');
    
    // Seed required users for tests
    const seed = await usersCollection.insertMany([
      { fullName: "Test Admin", email: "admin@test.com", role: "ADMIN", department: "CS", __t: "ADMIN" },
      { fullName: "Test Student", email: "student@test.com", role: "STUDENT", academicRepository: { currentSemester: 6, cgpa: 3.5 }, __t: "STUDENT", aiIntelligenceHub: { verifiedSkills: [], skillGapReport: { identifiedGaps: [], marketRelevanceScore: "0" } }, recommendations: { internalElectives: [] } },
      { fullName: "Test Counselor", email: "counselor@test.com", role: "COUNSELOR", mentorshipLogs: [], assignedStudents: [], __t: "COUNSELOR" },
      { fullName: "Test SuperAdmin", email: "super@test.com", role: "SUPER_ADMIN", __t: "SUPER_ADMIN", scraperConfig: { frequency: "daily", targetPlatforms: [] } }
    ]);

    adminId = seed.insertedIds[0];
    studentId = seed.insertedIds[1];
    counselorId = seed.insertedIds[2];
    superAdminId = seed.insertedIds[3];
  });

  afterAll(async () => {
    await User.deleteMany({});
    await mongoose.connection.close();
  });

  // Mock Request/Response objects
  const mockResponse = () => {
    const res = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    return res;
  };

  test("AdminController - getDepartmentStats", async () => {
    const req = { user: { id: adminId } };
    const res = mockResponse();
    await AdminController.getDepartmentStats(req, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ department: "CS" }));
  });

  test("StudentController - getDashboard", async () => {
    const req = { user: { id: studentId } };
    const res = mockResponse();
    await StudentController.getDashboard(req, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ profile: expect.any(Object) }));
  });

  test("CounselorController - getMentorshipStats", async () => {
    const req = { user: { id: counselorId } };
    const res = mockResponse();
    await CounselorController.getMentorshipStats(req, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ activeStudents: 0 }));
  });

  test("SuperAdminController - updateScraperConfig", async () => {
    const req = { body: { frequency: "weekly", targetPlatforms: ["LinkedIn"] } };
    const res = mockResponse();
    await SuperAdminController.updateScraperConfig(req, res);
    expect(res.status).toHaveBeenCalledWith(expect.any(Number));
  });
});
