const request = require("supertest");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const path = require("path");

// Resolve .env from the src folder
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const app = require("../app"); 
const User = require("../models/User");

// Ensure all Discriminators are registered before running tests
require("../models/Student");
require("../models/Admin");
require("../models/Counsler");
require("../models/SuperAdmin");

describe("User Authentication & RBAC Tests", () => {
  // Increased timeout for database connectivity
  jest.setTimeout(30000);

  let studentToken;
  const superAdminEmail = "root@gmail.com";
  const adminEmail = "admin@nu.edu.pk";
  const studentEmail = "saad@cfd.nu.edu.pk";

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGO_URI);
    }

    // 1. Wipe Database for a clean test run
    await User.deleteMany({});
    const hashedPassword = await bcrypt.hash("password123", 10);

    /**
     * 2. SEED VIA NATIVE COLLECTION
     * Direct insertion bypasses Mongoose 'pre-save' hooks and validators.
     * This is the most reliable way to seed data that relies on 
     * cross-document validation (like checking SuperAdmin for domains).
     */
    const usersCollection = mongoose.connection.collection('users');

    await usersCollection.insertMany([
      {
        fullName: "Global Controller",
        email: superAdminEmail,
        passwordHash: hashedPassword,
        role: "SUPER_ADMIN",
        universityManagement: {
          authorizedUniversities: [
            { universityName: "FAST-NUCES", domain: "nu.edu.pk", isActive: true }
          ]
        },
        __t: "SUPER_ADMIN" // Matches Discriminator Key
      },
      {
        fullName: "Muhammad Saad",
        email: studentEmail,
        passwordHash: hashedPassword,
        role: "STUDENT",
        academicRepository: { currentSemester: 6, cgpa: 3.5 },
        __t: "STUDENT"
      },
      {
        fullName: "Dept Admin",
        email: adminEmail,
        passwordHash: hashedPassword,
        role: "ADMIN",
        __t: "ADMIN"
      }
    ]);
  });

  afterAll(async () => {
    // Cleanup and close connection
    await User.deleteMany({});
    await mongoose.connection.close();
  });

  // ==========================================
  // 1. LOGIN SCENARIOS
  // ==========================================
  describe("Login Scenarios", () => {
    test("Should login student with campus subdomain (@cfd.nu.edu.pk)", async () => {
      const res = await request(app)
        .post("/api/v1/users/login")
        .send({ email: studentEmail, password: "password123" });

      // If this fails with 500, check if UserController uses { validateBeforeSave: false } on save()
      expect(res.statusCode).toBe(200);
      expect(res.body.role).toBe("STUDENT");
      expect(res.body).toHaveProperty("token");
      studentToken = res.body.token;
    });

    test("Should login admin with root domain (@nu.edu.pk)", async () => {
      const res = await request(app)
        .post("/api/v1/users/login")
        .send({ email: adminEmail, password: "password123" });

      expect(res.statusCode).toBe(200);
      expect(res.body.role).toBe("ADMIN");
      expect(res.body.redirectPath).toBe("/admin/dashboard");
    });

    test("Should return 401 for incorrect password", async () => {
      const res = await request(app)
        .post("/api/v1/users/login")
        .send({ email: studentEmail, password: "wrongpassword" });

      expect(res.statusCode).toBe(401);
      expect(res.body.message).toBe("Invalid credentials");
    });

    test("Should login student even if email has trailing spaces", async () => {
      const res = await request(app)
        .post("/api/v1/users/login")
        .send({ email: studentEmail + "   ", password: "password123" });

      expect(res.statusCode).toBe(200);
      expect(res.body.role).toBe("STUDENT");
      // Check redirect path to kill the StringLiteral mutant
      expect(res.body.redirectPath).toBe("/student/dashboard");
    });

    test("Should lock account after 5 failed attempts", async () => {
      // 5 failed attempts required
      for (let i = 0; i < 5; i++) {
        await request(app)
          .post("/api/v1/users/login")
          .send({ email: studentEmail, password: "wrongpassword" });
      }

      // 6th attempt should be blocked
      const res = await request(app)
        .post("/api/v1/users/login")
        .send({ email: studentEmail, password: "password123" });

      expect(res.statusCode).toBe(403);
      expect(res.body.message).toContain("Account locked");
    });
  });

  // ==========================================
  // 2. ACCESS CONTROL (RBAC)
  // ==========================================
  describe("Access Control", () => {
    test("Student should fetch own profile successfully with JWT", async () => {
      const res = await request(app)
        .get("/api/v1/users/profile")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.email).toBe(studentEmail);
      expect(res.body).not.toHaveProperty("passwordHash");
    });

    test("Student should be FORBIDDEN from Admin routes", async () => {
      const res = await request(app)
        .get("/api/v1/users/admin-data")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(res.statusCode).toBe(403);
      expect(res.body.message).toContain("Forbidden");
    });
  });
});