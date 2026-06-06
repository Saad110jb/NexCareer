const request = require("supertest");
const mongoose = require("mongoose");
const path = require("path");

// Load .env
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const app = require("../app");
const User = require("../models/User");
const ExternalCourseCache = require("../models/ExternalCourseCache");

describe("Super Admin Auth & Course Cache Schema Integration Tests", () => {
  jest.setTimeout(30000);

  const superadminEmail = "dev-root@nexcareer.com";
  const superadminPassword = "maintenanceRootPassword123";
  let superadminToken;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGO_URI);
    }
    // Clean up test data
    await User.deleteMany({ email: superadminEmail });
    await ExternalCourseCache.deleteMany({});
  });

  afterAll(async () => {
    await User.deleteMany({ email: superadminEmail });
    await ExternalCourseCache.deleteMany({});
    await mongoose.connection.close();
  });

  describe("Super Admin Auth (Domain Bypass Exception Rule)", () => {
    test("Should successfully register a Super Admin with an external domain", async () => {
      const res = await request(app)
        .post("/api/v1/superadmin/register")
        .send({
          name: "Developer Root",
          email: superadminEmail,
          password: superadminPassword
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.token).toBeDefined();
      expect(res.body.role).toBe("SUPER_ADMIN");
      expect(res.body.user.email).toBe(superadminEmail);

      const dbUser = await User.findOne({ email: superadminEmail });
      expect(dbUser).toBeDefined();
      expect(dbUser.role).toBe("SUPER_ADMIN");
      expect(dbUser.isApproved).toBe(true);
    });

    test("Should successfully login as Super Admin with an external domain", async () => {
      const res = await request(app)
        .post("/api/v1/superadmin/login")
        .send({
          email: superadminEmail,
          password: superadminPassword
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.token).toBeDefined();
      expect(res.body.role).toBe("SUPER_ADMIN");
      superadminToken = res.body.token;
    });

    test("Should block standard signup with an external domain", async () => {
      const res = await request(app)
        .post("/api/v1/auth/signup")
        .send({
          name: "Regular Student",
          email: "student@gmail.com",
          password: "password123",
          role: "STUDENT"
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toContain("University Domain Required");
    });

    test("Should permit Super Admin token on protected governance routes via middlewares", async () => {
      // Hit a protected superadmin-only route: `/api/v1/superadmin/overview`
      const res = await request(app)
        .get("/api/v1/superadmin/overview")
        .set("Authorization", `Bearer ${superadminToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.students).toBeDefined();
      expect(res.body.catalog).toBeDefined();
    });
  });

  describe("ExternalCourseCache Model Schema Validation & TTL index", () => {
    test("Should successfully save course details to ExternalCourseCache", async () => {
      const cacheData = {
        platform: "Udemy",
        externalId: "udemy_101",
        title: "  Mastering Node.js and Mongoose ", // Will be trimmed by Mongoose trim: true
        description: "An intensive course covering Node.js and mongoose data design patterns.",
        matchedSkills: ["node.js", "MongoDB", "Express"],
        enrollmentLink: "https://www.udemy.com/course/node-mongoose-mastering",
        rating: 4.8
      };

      const course = new ExternalCourseCache(cacheData);
      const savedCourse = await course.save();

      expect(savedCourse.platform).toBe("Udemy");
      expect(savedCourse.externalId).toBe("udemy_101");
      expect(savedCourse.title).toBe("Mastering Node.js and Mongoose"); // trimmed
      expect(savedCourse.description).toBe(cacheData.description);
      expect(savedCourse.matchedSkills).toContain("mongodb"); // lowercase
      expect(savedCourse.matchedSkills).toContain("node.js");
      expect(savedCourse.enrollmentLink).toBe(cacheData.enrollmentLink);
      expect(savedCourse.rating).toBe(4.8);
      expect(savedCourse.createdAt).toBeDefined();
    });

    test("Should enforce unique externalId on ExternalCourseCache documents", async () => {
      const cacheData2 = {
        platform: "Coursera",
        externalId: "udemy_101", // Duplicate
        title: "Different course",
        enrollmentLink: "https://www.coursera.org/different-course"
      };

      const course2 = new ExternalCourseCache(cacheData2);
      await expect(course2.save()).rejects.toThrow();
    });

    test("Should validate enum platform values", async () => {
      const invalidCache = {
        platform: "Pluralsight", // Invalid platform value
        externalId: "pluralsight_202",
        title: "JS Fundamentals",
        enrollmentLink: "https://www.pluralsight.com/js"
      };

      const course = new ExternalCourseCache(invalidCache);
      await expect(course.save()).rejects.toThrow();
    });
  });
});
