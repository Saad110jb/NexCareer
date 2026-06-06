/**
 * externalCourseService.test.js
 *
 * Integration tests for UC-13 / Task 3:
 * Third-Party API Integration Services (Coursera & Udemy)
 *
 * Test strategy:
 *  - Unit-level: validate mock data shapes and bulkWrite upsert logic
 *  - Integration: supertest calls to the sync and list endpoints
 *  - Security: verify superadminOnly middleware blocks non-SA tokens
 *
 * All tests run against the in-memory test DB (nexcareer_test_db).
 */

require("dotenv").config({ path: "src/.env" });
require("dotenv").config({ path: ".env" });

const mongoose = require("mongoose");
const supertest = require("supertest");
const app       = require("../app");

const {
  fetchFromUdemyLive,
  fetchFromCourseraLive,
  upsertCoursesToCache,
  syncExternalCourses,
  UDEMY_MOCK,
  COURSERA_MOCK
} = require("../services/externalCourseService");

const ExternalCourseCache = require("../models/ExternalCourseCache");
const User    = require("../models/User");
const bcrypt  = require("bcryptjs");
const jwt     = require("jsonwebtoken");

// ─── Test helpers ─────────────────────────────────────────────────────────────

function makeToken(userId, role) {
  return jwt.sign({ id: userId, role }, process.env.JWT_SECRET, { expiresIn: "1h" });
}

// ─── Test suite setup ─────────────────────────────────────────────────────────

const SA_EMAIL    = "ec.superadmin@nexcareer.com";
const ADMIN_EMAIL = "ec.admin@nu.edu.pk";
const STU_EMAIL   = "ec.student@nu.edu.pk";

let saToken, adminToken, stuToken;

beforeAll(async () => {
  // Force test DB
  if (!process.env.MONGO_URI.includes("test")) {
    process.env.MONGO_URI = process.env.MONGO_URI.replace(/\/nexcareer_db\b/, "/nexcareer_test_db");
  }
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(process.env.MONGO_URI);
  }

  // Clean up test records
  await User.deleteMany({ email: { $in: [SA_EMAIL, ADMIN_EMAIL, STU_EMAIL] } });
  await ExternalCourseCache.deleteMany({
    externalId: { $in: [...UDEMY_MOCK.map(c => c.externalId), ...COURSERA_MOCK.map(c => c.externalId)] }
  });

  const hash = await bcrypt.hash("Test1234!", 10);

  const SuperAdmin = require("../models/SuperAdmin");
  const Admin      = require("../models/Admin");
  const Student    = require("../models/Student");

  const [sa, admin, stu] = await Promise.all([
    SuperAdmin.create({ fullName: "EC Super Admin", email: SA_EMAIL,    passwordHash: hash, role: "SUPER_ADMIN", isApproved: true }),
    Admin.create({      fullName: "EC Admin",       email: ADMIN_EMAIL,  passwordHash: hash, role: "ADMIN",       isApproved: true, department: "CS" }),
    new Student({       fullName: "EC Student",      email: STU_EMAIL,    passwordHash: hash, role: "STUDENT",     isApproved: true }).save({ validateBeforeSave: false })
  ]);

  saToken    = makeToken(sa._id,    "SUPER_ADMIN");
  adminToken = makeToken(admin._id, "ADMIN");
  stuToken   = makeToken(stu._id,   "STUDENT");
});

afterAll(async () => {
  await User.deleteMany({ email: { $in: [SA_EMAIL, ADMIN_EMAIL, STU_EMAIL] } });
  await ExternalCourseCache.deleteMany({
    externalId: { $in: [...UDEMY_MOCK.map(c => c.externalId), ...COURSERA_MOCK.map(c => c.externalId)] }
  });
  await mongoose.disconnect();
});

// ─── Unit: Mock data shapes ───────────────────────────────────────────────────

describe("External Course Service — Unit Tests", () => {
  describe("fetchFromUdemyLive (mock fallback)", () => {
    it("should return correctly shaped Udemy course objects", async () => {
      // Temporarily clear credentials to force mock path
      const savedId  = process.env.UDEMY_CLIENT_ID;
      const savedSec = process.env.UDEMY_CLIENT_SECRET;
      process.env.UDEMY_CLIENT_ID     = "";
      process.env.UDEMY_CLIENT_SECRET = "";

      const results = await fetchFromUdemyLive("python");

      expect(Array.isArray(results)).toBe(true);
      expect(results.length).toBeGreaterThan(0);

      const first = results[0];
      expect(first).toHaveProperty("externalId");
      expect(first).toHaveProperty("title");
      expect(first).toHaveProperty("description");
      expect(first).toHaveProperty("enrollmentLink");
      expect(typeof first.externalId).toBe("string");
      expect(first.enrollmentLink).toMatch(/udemy\.com/i);
      expect(Array.isArray(first.matchedSkills)).toBe(true);
      expect(first.matchedSkills).toContain("python");

      process.env.UDEMY_CLIENT_ID     = savedId;
      process.env.UDEMY_CLIENT_SECRET = savedSec;
    });

    it("UDEMY_MOCK should contain exactly 10 courses", () => {
      expect(UDEMY_MOCK).toHaveLength(10);
    });
  });

  describe("fetchFromCourseraLive (mock fallback)", () => {
    it("should return correctly shaped Coursera course objects", async () => {
      const savedKey = process.env.COURSERA_API_KEY;
      process.env.COURSERA_API_KEY = "";

      const results = await fetchFromCourseraLive("machine learning");

      expect(Array.isArray(results)).toBe(true);
      expect(results.length).toBeGreaterThan(0);

      const first = results[0];
      expect(first).toHaveProperty("externalId");
      expect(first).toHaveProperty("title");
      expect(first).toHaveProperty("description");
      expect(first).toHaveProperty("enrollmentLink");
      expect(typeof first.externalId).toBe("string");
      expect(first.enrollmentLink).toMatch(/coursera\.org/i);
      expect(Array.isArray(first.matchedSkills)).toBe(true);

      process.env.COURSERA_API_KEY = savedKey;
    });

    it("COURSERA_MOCK should contain exactly 10 courses", () => {
      expect(COURSERA_MOCK).toHaveLength(10);
    });
  });

  describe("upsertCoursesToCache — atomic bulkWrite upsert", () => {
    beforeEach(async () => {
      await ExternalCourseCache.deleteMany({
        externalId: { $in: UDEMY_MOCK.map(c => c.externalId) }
      });
    });

    it("should persist new entries and return correct upserted count", async () => {
      const coursesToInsert = UDEMY_MOCK.map(c => ({
        ...c,
        platform: "Udemy",
        matchedSkills: ["python"]
      }));

      const stats = await upsertCoursesToCache(coursesToInsert);

      expect(stats).toHaveProperty("upserted");
      expect(stats).toHaveProperty("modified");
      expect(stats).toHaveProperty("total");
      expect(stats.upserted).toBe(10);
      expect(stats.total).toBe(10);

      const count = await ExternalCourseCache.countDocuments({
        externalId: { $in: UDEMY_MOCK.map(c => c.externalId) }
      });
      expect(count).toBe(10);
    });

    it("should deduplicate matchedSkills via $addToSet on re-sync", async () => {
      const coursesToInsert = [UDEMY_MOCK[0]].map(c => ({
        ...c,
        platform: "Udemy",
        matchedSkills: ["python"]
      }));

      // Insert once
      await upsertCoursesToCache(coursesToInsert);

      // Sync again with additional skills
      await upsertCoursesToCache([{
        ...UDEMY_MOCK[0],
        platform: "Udemy",
        matchedSkills: ["python", "data-science"]
      }]);

      // Sync once more with duplicate "python" — should NOT duplicate
      await upsertCoursesToCache([{
        ...UDEMY_MOCK[0],
        platform: "Udemy",
        matchedSkills: ["python", "machine-learning"]
      }]);

      const doc = await ExternalCourseCache.findOne({ externalId: UDEMY_MOCK[0].externalId, platform: "Udemy" });
      expect(doc).toBeTruthy();

      // $addToSet guarantees no duplicates
      const pythonOccurrences = doc.matchedSkills.filter(s => s === "python").length;
      expect(pythonOccurrences).toBe(1);

      // All unique skills should be present
      expect(doc.matchedSkills).toContain("python");
      expect(doc.matchedSkills).toContain("data-science");
      expect(doc.matchedSkills).toContain("machine-learning");
    });

    it("should handle empty array without throwing", async () => {
      const stats = await upsertCoursesToCache([]);
      expect(stats.upserted).toBe(0);
      expect(stats.modified).toBe(0);
      expect(stats.total).toBe(0);
    });
  });
});

// ─── Integration: API Endpoints ───────────────────────────────────────────────

describe("External Course API — Integration Tests", () => {
  describe("POST /api/v1/superadmin/external-courses/sync", () => {
    it("should return 200 with sync stats when Super Admin calls it", async () => {
      const res = await supertest(app)
        .post("/api/v1/superadmin/external-courses/sync")
        .set("Authorization", `Bearer ${saToken}`)
        .send({ keyword: "web development" })
        .expect(200);

      expect(res.body).toHaveProperty("message");
      expect(res.body).toHaveProperty("stats");
      expect(res.body.stats).toHaveProperty("udemyCount");
      expect(res.body.stats).toHaveProperty("courseraCount");
      expect(res.body.stats).toHaveProperty("upserted");
      expect(res.body.stats).toHaveProperty("modified");
      expect(res.body.stats).toHaveProperty("total");
      expect(typeof res.body.stats.total).toBe("number");
    });

    it("should return 403 when an ADMIN token is used", async () => {
      await supertest(app)
        .post("/api/v1/superadmin/external-courses/sync")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ keyword: "react" })
        .expect(403);
    });

    it("should return 403 when a STUDENT token is used", async () => {
      await supertest(app)
        .post("/api/v1/superadmin/external-courses/sync")
        .set("Authorization", `Bearer ${stuToken}`)
        .send({ keyword: "sql" })
        .expect(403);
    });

    it("should return 403 when no token is provided", async () => {
      await supertest(app)
        .post("/api/v1/superadmin/external-courses/sync")
        .send({ keyword: "python" })
        .expect(403);
    });
  });

  describe("GET /api/v1/superadmin/external-courses", () => {
    beforeAll(async () => {
      // Seed some courses for pagination tests
      const seed = COURSERA_MOCK.slice(0, 5).map(c => ({
        ...c,
        platform: "Coursera",
        matchedSkills: ["test-seed"]
      }));
      await upsertCoursesToCache(seed);
    });

    it("should return 200 with courses array and pagination metadata", async () => {
      const res = await supertest(app)
        .get("/api/v1/superadmin/external-courses")
        .set("Authorization", `Bearer ${saToken}`)
        .expect(200);

      expect(res.body).toHaveProperty("courses");
      expect(res.body).toHaveProperty("pagination");
      expect(Array.isArray(res.body.courses)).toBe(true);
      expect(res.body.pagination).toHaveProperty("total");
      expect(res.body.pagination).toHaveProperty("page");
      expect(res.body.pagination).toHaveProperty("limit");
      expect(res.body.pagination).toHaveProperty("totalPages");
    });

    it("should filter by platform when ?platform=Coursera is given", async () => {
      const res = await supertest(app)
        .get("/api/v1/superadmin/external-courses?platform=Coursera")
        .set("Authorization", `Bearer ${saToken}`)
        .expect(200);

      const nonCoursera = res.body.courses.filter(c => c.platform !== "Coursera");
      expect(nonCoursera.length).toBe(0);
    });

    it("should return 403 for STUDENT token", async () => {
      await supertest(app)
        .get("/api/v1/superadmin/external-courses")
        .set("Authorization", `Bearer ${stuToken}`)
        .expect(403);
    });
  });

  describe("GET /api/v1/courses/external (public student-facing)", () => {
    it("should return 200 with courses even without a token", async () => {
      const res = await supertest(app)
        .get("/api/v1/courses/external")
        .expect(200);

      expect(res.body).toHaveProperty("courses");
      expect(Array.isArray(res.body.courses)).toBe(true);
      expect(res.body).toHaveProperty("pagination");
    });

    it("should respect the ?limit query parameter", async () => {
      const res = await supertest(app)
        .get("/api/v1/courses/external?limit=3")
        .expect(200);

      expect(res.body.courses.length).toBeLessThanOrEqual(3);
    });
  });
});
