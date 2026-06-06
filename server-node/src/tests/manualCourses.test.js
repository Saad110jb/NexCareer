const request = require("supertest");
const mongoose = require("mongoose");
const path = require("path");

// Load .env
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const app = require("../app");
const User = require("../models/User");
const ExternalCourseCache = require("../models/ExternalCourseCache");

describe("Super Admin Manual External Course Registration Integration Tests", () => {
  jest.setTimeout(30000);

  const superadminEmail = "dev-manual-root@nexcareer.com";
  const superadminPassword = "manualRootPassword123";
  let superadminToken;

  const adminEmail = "admin-manual@nu.edu.pk";
  const adminPassword = "password123";
  let adminToken;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGO_URI);
    }
    // Clean up test data
    await User.deleteMany({ email: { $in: [superadminEmail, adminEmail] } });
    await ExternalCourseCache.deleteMany({ externalId: /^manual_/ });

    // Register superadmin
    await request(app)
      .post("/api/v1/superadmin/register")
      .send({
        name: "Manual Root",
        email: superadminEmail,
        password: superadminPassword
      });

    // Login superadmin
    const saLogin = await request(app)
      .post("/api/v1/superadmin/login")
      .send({
        email: superadminEmail,
        password: superadminPassword
      });
    superadminToken = saLogin.body.token;

    // Create a regular admin for testing unauthorized access
    const bcrypt = require("bcryptjs");
    const Admin = require("../models/Admin");
    const hashedPassword = await bcrypt.hash(adminPassword, 10);
    await Admin.create({
      fullName: "Regular Admin",
      email: adminEmail,
      passwordHash: hashedPassword,
      role: "ADMIN",
      department: "Computer Science",
      isApproved: true
    });

    // Login regular admin to get token
    const adminLogin = await request(app)
      .post("/api/auth/login")
      .send({
        email: adminEmail,
        password: adminPassword
      });
    adminToken = adminLogin.body.token;
  });

  afterAll(async () => {
    await User.deleteMany({ email: { $in: [superadminEmail, adminEmail] } });
    await ExternalCourseCache.deleteMany({ externalId: /^manual_/ });
    await mongoose.connection.close();
  });

  describe("POST /api/v1/superadmin/external-courses/manual", () => {
    test("Should allow Super Admin to manually register a custom course", async () => {
      const courseData = {
        title: "Docker & Kubernetes for Production Workloads",
        platform: "Udemy",
        enrollmentLink: "https://www.udemy.com/course/docker-k8s-prod/",
        matchedSkills: ["Docker", "Kubernetes", "DevOps"],
        description: "A comprehensive course covering Docker image optimization, Kubernetes orchestrations, and CI/CD pipelines.",
        rating: 4.9,
        numStudents: 1250
      };

      const res = await request(app)
        .post("/api/v1/superadmin/external-courses/manual")
        .set("Authorization", `Bearer ${superadminToken}`)
        .send(courseData);

      expect(res.statusCode).toBe(201);
      expect(res.body.course).toBeDefined();
      expect(res.body.course.title).toBe(courseData.title);
      expect(res.body.course.platform).toBe(courseData.platform);
      expect(res.body.course.enrollmentLink).toBe(courseData.enrollmentLink);
      expect(res.body.course.externalId).toMatch(/^manual_/);
      expect(res.body.course.matchedSkills).toContain("docker");
      expect(res.body.course.matchedSkills).toContain("kubernetes");
      expect(res.body.course.rating).toBe(courseData.rating);
      expect(res.body.course.numStudents).toBe(courseData.numStudents);

      // Verify record is queryable
      const dbCourse = await ExternalCourseCache.findOne({ externalId: res.body.course.externalId });
      expect(dbCourse).toBeDefined();
      expect(dbCourse.title).toBe(courseData.title);
    });

    test("Should reject manual registration with missing required fields", async () => {
      const invalidData = {
        title: "Incomplete course",
        platform: "Udemy"
        // missing enrollmentLink
      };

      const res = await request(app)
        .post("/api/v1/superadmin/external-courses/manual")
        .set("Authorization", `Bearer ${superadminToken}`)
        .send(invalidData);

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toContain("required");
    });

    test("Should reject manual registration with invalid platform enum value", async () => {
      const courseData = {
        title: "Advanced DevOps",
        platform: "Pluralsight", // Invalid platform
        enrollmentLink: "https://www.pluralsight.com/courses/adv-devops"
      };

      const res = await request(app)
        .post("/api/v1/superadmin/external-courses/manual")
        .set("Authorization", `Bearer ${superadminToken}`)
        .send(courseData);

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toContain("platform must be");
    });

    test("Should deny non-Super Admin (regular Admin) access to manual registration", async () => {
      const courseData = {
        title: "Unauthorized Course",
        platform: "Coursera",
        enrollmentLink: "https://www.coursera.org/learn/unauth"
      };

      const res = await request(app)
        .post("/api/v1/superadmin/external-courses/manual")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(courseData);

      expect(res.statusCode).toBe(403);
    });
  });

  describe("GET /api/v1/superadmin/external-courses (Cache retrieval check)", () => {
    test("Should retrieve manually added courses inside filter searches", async () => {
      // Create a specific course manually first
      const courseData = {
        title: "Unique React Query Tutorial",
        platform: "Coursera",
        enrollmentLink: "https://www.coursera.org/learn/react-query-unique",
        matchedSkills: ["React Query", "React"]
      };

      await request(app)
        .post("/api/v1/superadmin/external-courses/manual")
        .set("Authorization", `Bearer ${superadminToken}`)
        .send(courseData);

      // Search by keyword
      const res = await request(app)
        .get("/api/v1/superadmin/external-courses")
        .set("Authorization", `Bearer ${superadminToken}`)
        .query({ keyword: "React Query" });

      expect(res.statusCode).toBe(200);
      expect(res.body.courses).toBeDefined();
      expect(res.body.courses.length).toBeGreaterThanOrEqual(1);
      const match = res.body.courses.find(c => c.title === courseData.title);
      expect(match).toBeDefined();
      expect(match.platform).toBe(courseData.platform);
    });
  });
});
