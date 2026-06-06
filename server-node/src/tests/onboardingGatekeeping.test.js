const request = require("supertest");
const mongoose = require("mongoose");
const path = require("path");

// Load .env
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const app = require("../app");
const User = require("../models/User");

// Ensure discriminator models are registered
require("../models/Admin");
require("../models/Student");
require("../models/Counsler");

describe("User Onboarding & Gatekeeping (UC-17) Integration Tests", () => {
  jest.setTimeout(30000);

  const adminEmail = "onboard.admin@nu.edu.pk";
  const authPassword = "securePassword123";

  let adminToken;
  let createdUsers = [];

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGO_URI);
    }

    // Clean up any test users
    await User.deleteMany({ email: /onboard/ });

    // Create and login admin
    await request(app)
      .post("/api/auth/register")
      .send({
        name: "Onboard Admin",
        email: adminEmail,
        password: authPassword,
        role: "ADMIN"
      });

    // Explicitly approve the admin to ensure login works
    await User.updateOne({ email: adminEmail }, { isApproved: true });

    const adminLogin = await request(app)
      .post("/api/auth/login")
      .send({
        email: adminEmail,
        password: authPassword
      });
    adminToken = adminLogin.body.token;
  });

  afterAll(async () => {
    // Clean up test data and close connection
    await User.deleteMany({ email: /onboard/ });
    await mongoose.connection.close();
  });

  // ==========================================
  // 1. FLOW B: PUBLIC RESTRICTED SELF-SIGNUP
  // ==========================================
  describe("Flow B: Restricted Public Self-Sign-Up", () => {
    test("Should reject registration for non-university domains (e.g. gmail.com)", async () => {
      const res = await request(app)
        .post("/api/v1/auth/signup")
        .send({
          name: "Hacker Student",
          email: "hacker@gmail.com",
          password: "password123",
          role: "STUDENT"
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toBe("University Domain Required");
    });

    test("Should successfully sign up public user with isApproved: false", async () => {
      const email = "onboard.student1@nu.edu.pk";
      const res = await request(app)
        .post("/api/v1/auth/signup")
        .send({
          name: "Pending Student One",
          email,
          password: "password123",
          role: "STUDENT"
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.user.isApproved).toBe(false);

      // Verify user is in DB
      const user = await User.findOne({ email });
      expect(user).toBeDefined();
      expect(user.isApproved).toBe(false);
    });

    test("Should block unapproved user from logging in", async () => {
      const res = await request(app)
        .post("/api/auth/login")
        .send({
          email: "onboard.student1@nu.edu.pk",
          password: "password123"
        });

      expect(res.statusCode).toBe(403);
      expect(res.body.message).toContain("pending admin approval");
    });
  });

  // ==========================================
  // 2. FLOW A: ADMIN USER PROVISIONING
  // ==========================================
  describe("Flow A: Admin Direct Provisioning & Actions", () => {
    test("Should allow Admin to create user directly with isApproved: true", async () => {
      const email = "onboard.counselor1@nu.edu.pk";
      const res = await request(app)
        .post("/api/v1/admin/users/create")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Approved Counselor",
          email,
          role: "COUNSELOR"
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.user.isApproved).toBe(true);

      const user = await User.findOne({ email });
      expect(user).toBeDefined();
      expect(user.isApproved).toBe(true);
      expect(user.role).toBe("COUNSELOR");
    });

    test("Should reject Admin provisioning with duplicate email", async () => {
      const res = await request(app)
        .post("/api/v1/admin/users/create")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Approved Counselor",
          email: "onboard.counselor1@nu.edu.pk",
          role: "COUNSELOR"
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toContain("already exists");
    });

    test("Should fetch active and pending lists accurately", async () => {
      const activeRes = await request(app)
        .get("/api/v1/admin/users/active")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(activeRes.statusCode).toBe(200);
      const activeEmails = activeRes.body.map(u => u.email);
      expect(activeEmails).toContain("onboard.counselor1@nu.edu.pk");
      expect(activeEmails).not.toContain("onboard.student1@nu.edu.pk");

      const pendingRes = await request(app)
        .get("/api/v1/admin/users/pending")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(pendingRes.statusCode).toBe(200);
      const pendingEmails = pendingRes.body.map(u => u.email);
      expect(pendingEmails).toContain("onboard.student1@nu.edu.pk");
      expect(pendingEmails).not.toContain("onboard.counselor1@nu.edu.pk");
    });

    test("Should allow Admin to approve pending self-registered request", async () => {
      const pendingUser = await User.findOne({ email: "onboard.student1@nu.edu.pk" });
      
      const res = await request(app)
        .put(`/api/v1/admin/users/approve/${pendingUser._id}`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.user.isApproved).toBe(true);

      // Verify student can login now
      const loginRes = await request(app)
        .post("/api/auth/login")
        .send({
          email: "onboard.student1@nu.edu.pk",
          password: "password123"
        });
      expect(loginRes.statusCode).toBe(200);
      expect(loginRes.body.token).toBeDefined();
    });

    test("Should allow Admin to reject (delete) pending registration", async () => {
      // Sign up student2
      const signupRes = await request(app)
        .post("/api/v1/auth/signup")
        .send({
          name: "Student Two",
          email: "onboard.student2@nu.edu.pk",
          password: "password123",
          role: "STUDENT"
        });
      const studentId = signupRes.body.user.id;

      // Reject (delete) student2
      const res = await request(app)
        .delete(`/api/v1/admin/users/reject/${studentId}`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.statusCode).toBe(200);

      // Verify student2 is removed from DB
      const deletedUser = await User.findById(studentId);
      expect(deletedUser).toBeNull();
    });
  });

  // ==========================================
  // 3. BULK CSV IMPORT
  // ==========================================
  describe("Flow A: Bulk Whitelisting / Import via CSV", () => {
    test("Should reject CSV import containing invalid email domains", async () => {
      const csvContent = `name,email,role\nBatch Student,onboard.csv1@nu.edu.pk,STUDENT\nInvalid Student,invalid@gmail.com,STUDENT`;
      
      const res = await request(app)
        .post("/api/v1/admin/users/bulk-import")
        .set("Authorization", `Bearer ${adminToken}`)
        .attach("file", Buffer.from(csvContent), "users.csv");

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toBe("University Domain Required");
    });

    test("Should successfully bulk whitelist valid CSV records", async () => {
      const csvContent = `name,email,role\nOnboard CSV One,onboard.csv1@nu.edu.pk,STUDENT\nOnboard CSV Two,onboard.csv2@nu.edu.pk,COUNSELOR`;

      const res = await request(app)
        .post("/api/v1/admin/users/bulk-import")
        .set("Authorization", `Bearer ${adminToken}`)
        .attach("file", Buffer.from(csvContent), "users.csv");

      expect(res.statusCode).toBe(201);
      expect(res.body.message).toContain("Successfully imported 2 users");

      // Verify they are active in DB
      const u1 = await User.findOne({ email: "onboard.csv1@nu.edu.pk" });
      expect(u1).toBeDefined();
      expect(u1.isApproved).toBe(true);
      expect(u1.role).toBe("STUDENT");

      const u2 = await User.findOne({ email: "onboard.csv2@nu.edu.pk" });
      expect(u2).toBeDefined();
      expect(u2.isApproved).toBe(true);
      expect(u2.role).toBe("COUNSELOR");
    });

    test("Should successfully bulk import CSV records using body fallback role and unique passwords", async () => {
      const csvContent = `name,email\nFallback Student One,onboard.fallback1@nu.edu.pk\nFallback Student Two,onboard.fallback2@nu.edu.pk`;

      const res = await request(app)
        .post("/api/v1/admin/users/bulk-import")
        .set("Authorization", `Bearer ${adminToken}`)
        .field("role", "STUDENT")
        .attach("file", Buffer.from(csvContent), "users.csv");

      expect(res.statusCode).toBe(201);
      expect(res.body.message).toContain("Successfully imported 2 users");

      // Verify they are active in DB and have STUDENT role
      const u1 = await User.findOne({ email: "onboard.fallback1@nu.edu.pk" });
      expect(u1).toBeDefined();
      expect(u1.role).toBe("STUDENT");
      expect(u1.tempPassword).toMatch(/^fallbackstudentone\d{4}$/);

      const u2 = await User.findOne({ email: "onboard.fallback2@nu.edu.pk" });
      expect(u2).toBeDefined();
      expect(u2.role).toBe("STUDENT");
      expect(u2.tempPassword).toMatch(/^fallbackstudenttwo\d{4}$/);
    });
  });
});
