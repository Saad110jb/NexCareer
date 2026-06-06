const request = require("supertest");
const mongoose = require("mongoose");
const path = require("path");

require("dotenv").config({ path: path.join(__dirname, "../.env") });

const app = require("../app");
const User = require("../models/User");

// Ensure discriminator models are registered
require("../models/Admin");
require("../models/Student");
require("../models/Counsler");

describe("Administrative Control Structure (UC-17) Security & Hierarchy Tests", () => {
  jest.setTimeout(30000);

  const superAdminEmail = "hierarchy.super@nu.edu.pk";
  const headAdminEmail = "hierarchy.head@nu.edu.pk";
  const standardAdminEmail = "hierarchy.standard@nu.edu.pk";
  const studentEmail = "hierarchy.student@nu.edu.pk";
  const counselorEmail = "hierarchy.counselor@nu.edu.pk";
  const testPassword = "Password123!";

  let superAdminToken;
  let headAdminToken;
  let standardAdminToken;

  let headAdminId;
  let standardAdminId;
  let studentId;
  let counselorId;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGO_URI);
    }

    // Cleanup
    await User.deleteMany({ email: /hierarchy/ });

    // 1. Create Super Admin directly in DB (or sign up)
    const SuperAdmin = require("../models/SuperAdmin");
    const bcrypt = require("bcryptjs");
    const hashedPassword = await bcrypt.hash(testPassword, 10);

    const superAdmin = await SuperAdmin.create({
      fullName: "Hierarchy Super",
      email: superAdminEmail,
      passwordHash: hashedPassword,
      role: "SUPER_ADMIN",
      isApproved: true
    });

    // Login Super Admin
    const superLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: superAdminEmail, password: testPassword });
    superAdminToken = superLogin.body.token;

    // 2. Super Admin provisions Head Admin
    const headRes = await request(app)
      .post("/api/v1/superadmin/head-admin/create")
      .set("Authorization", `Bearer ${superAdminToken}`)
      .send({
        name: "Hierarchy Head",
        email: headAdminEmail
      });
    expect(headRes.statusCode).toBe(201);
    headAdminId = headRes.body.user.id;

    // Set password for Head Admin in DB to enable login
    await User.updateOne({ email: headAdminEmail }, { passwordHash: hashedPassword });

    const headLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: headAdminEmail, password: testPassword });
    headAdminToken = headLogin.body.token;

    // 3. Head Admin provisions Standard Admin
    const standardRes = await request(app)
      .post("/api/v1/admin/users/create")
      .set("Authorization", `Bearer ${headAdminToken}`)
      .send({
        name: "Hierarchy Standard",
        email: standardAdminEmail,
        role: "ADMIN"
      });
    expect(standardRes.statusCode).toBe(201);
    standardAdminId = standardRes.body.user.id;

    // Set password for Standard Admin in DB to enable login
    await User.updateOne({ email: standardAdminEmail }, { passwordHash: hashedPassword });

    const standardLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: standardAdminEmail, password: testPassword });
    standardAdminToken = standardLogin.body.token;

    // 4. Head Admin provisions student and counselor for deletion testing
    const studentRes = await request(app)
      .post("/api/v1/admin/users/create")
      .set("Authorization", `Bearer ${headAdminToken}`)
      .send({
        name: "Hierarchy Student",
        email: studentEmail,
        role: "STUDENT"
      });
    studentId = studentRes.body.user.id;

    const counselorRes = await request(app)
      .post("/api/v1/admin/users/create")
      .set("Authorization", `Bearer ${headAdminToken}`)
      .send({
        name: "Hierarchy Counselor",
        email: counselorEmail,
        role: "COUNSELOR"
      });
    counselorId = counselorRes.body.user.id;
  });

  afterAll(async () => {
    await User.deleteMany({ email: /hierarchy/ });
    await mongoose.connection.close();
  });

  // ==========================================
  // 1. SUPERADMIN FIREWALL & PROVISIONING RULES
  // ==========================================
  describe("Superadmin Firewall & Provisioning Controls", () => {
    test("Standard Admin must be blocked from creating any administrative profile", async () => {
      const res = await request(app)
        .post("/api/v1/admin/users/create")
        .set("Authorization", `Bearer ${standardAdminToken}`)
        .send({
          name: "Standard Trying Admin",
          email: "hierarchy.tryadmin@nu.edu.pk",
          role: "ADMIN"
        });
      expect(res.statusCode).toBe(403);
    });

    test("Head Admin must be blocked from creating a Head Admin", async () => {
      const res = await request(app)
        .post("/api/v1/admin/users/create")
        .set("Authorization", `Bearer ${headAdminToken}`)
        .send({
          name: "Head Trying Head",
          email: "hierarchy.tryhead@nu.edu.pk",
          role: "ADMIN",
          isHeadAdmin: true
        });
      expect(res.statusCode).toBe(403);
    });

    test("Standard/Head Admins must be blocked from setting isHeadAdmin: true on creation", async () => {
      const res = await request(app)
        .post("/api/v1/admin/users/create")
        .set("Authorization", `Bearer ${headAdminToken}`)
        .send({
          name: "Try Head Promotion",
          email: "hierarchy.trypromo@nu.edu.pk",
          role: "ADMIN",
          isHeadAdmin: true
        });
      expect(res.statusCode).toBe(403);
    });

    test("Standard/Head Admins must be blocked from setting isHeadAdmin: true on updates", async () => {
      const res = await request(app)
        .put(`/api/v1/admin/users/${standardAdminId}`)
        .set("Authorization", `Bearer ${headAdminToken}`)
        .send({
          isHeadAdmin: true
        });
      expect(res.statusCode).toBe(403);
    });

    test("Superadmin succeeds in creating a Head Admin", async () => {
      const email = "hierarchy.newhead@nu.edu.pk";
      const res = await request(app)
        .post("/api/v1/superadmin/head-admin/create")
        .set("Authorization", `Bearer ${superAdminToken}`)
        .send({
          name: "New Head Admin",
          email
        });
      expect(res.statusCode).toBe(201);
      expect(res.body.user.isHeadAdmin).toBe(true);

      const dbUser = await User.findOne({ email });
      expect(dbUser).toBeDefined();
      expect(dbUser.isHeadAdmin).toBe(true);
    });

    test("Standard/Head Admin must be blocked from updating a Superadmin profile", async () => {
      const superAdminUser = await User.findOne({ role: "SUPER_ADMIN" });
      const res = await request(app)
        .put(`/api/v1/admin/users/${superAdminUser._id}`)
        .set("Authorization", `Bearer ${headAdminToken}`)
        .send({
          fullName: "Attempted Hack Name"
        });
      expect(res.statusCode).toBe(403);
    });

    test("Head Admin must be blocked from updating another Head Admin profile", async () => {
      const anotherHead = await User.create({
        fullName: "Another Head Admin",
        email: "hierarchy.edithead@nu.edu.pk",
        passwordHash: "hash",
        role: "ADMIN",
        isHeadAdmin: true,
        isApproved: true
      });

      const res = await request(app)
        .put(`/api/v1/admin/users/${anotherHead._id}`)
        .set("Authorization", `Bearer ${headAdminToken}`)
        .send({
          fullName: "Head Admin Attempted Hack"
        });
      expect(res.statusCode).toBe(403);
    });

    test("Superadmin accounts cannot be approved by either Head Admin or Superadmin", async () => {
      const superAdminUser = await User.findOne({ role: "SUPER_ADMIN" });
      
      // Try with Head Admin
      const res1 = await request(app)
        .put(`/api/v1/admin/users/approve/${superAdminUser._id}`)
        .set("Authorization", `Bearer ${headAdminToken}`);
      expect(res1.statusCode).toBe(403);

      // Try with Superadmin
      const res2 = await request(app)
        .put(`/api/v1/admin/users/approve/${superAdminUser._id}`)
        .set("Authorization", `Bearer ${superAdminToken}`);
      expect(res2.statusCode).toBe(403);
    });
  });

  // ==========================================
  // 2. HIERARCHICAL DELETION RULES
  // ==========================================
  describe("Hierarchical Deletion Controls", () => {
    test("Standard Admin must be blocked from deleting Standard Admins", async () => {
      const res = await request(app)
        .delete(`/api/v1/admin/users/${standardAdminId}`)
        .set("Authorization", `Bearer ${standardAdminToken}`);
      expect(res.statusCode).toBe(403);
    });

    test("Standard Admin must be blocked from deleting Head Admins", async () => {
      const res = await request(app)
        .delete(`/api/v1/admin/users/${headAdminId}`)
        .set("Authorization", `Bearer ${standardAdminToken}`);
      expect(res.statusCode).toBe(403);
    });

    test("Head Admin must be blocked from deleting other Head Admins", async () => {
      // Create another head admin first
      const anotherHead = await User.create({
        fullName: "Another Head",
        email: "hierarchy.anotherhead@nu.edu.pk",
        passwordHash: "hash",
        role: "ADMIN",
        isHeadAdmin: true,
        isApproved: true
      });

      const res = await request(app)
        .delete(`/api/v1/admin/users/${anotherHead._id}`)
        .set("Authorization", `Bearer ${headAdminToken}`);
      expect(res.statusCode).toBe(403);
    });

    test("Head Admin must be blocked from deleting self to prevent lockout", async () => {
      const res = await request(app)
        .delete(`/api/v1/admin/users/${headAdminId}`)
        .set("Authorization", `Bearer ${headAdminToken}`);
      expect(res.statusCode).toBe(403);
    });

    test("Standard Admin succeeds in deleting a Student", async () => {
      const res = await request(app)
        .delete(`/api/v1/admin/users/${studentId}`)
        .set("Authorization", `Bearer ${standardAdminToken}`);
      expect(res.statusCode).toBe(200);

      const dbUser = await User.findById(studentId);
      expect(dbUser).toBeNull();
    });

    test("Standard Admin succeeds in deleting a Counselor", async () => {
      const res = await request(app)
        .delete(`/api/v1/admin/users/${counselorId}`)
        .set("Authorization", `Bearer ${standardAdminToken}`);
      expect(res.statusCode).toBe(200);

      const dbUser = await User.findById(counselorId);
      expect(dbUser).toBeNull();
    });

    test("Head Admin succeeds in deleting a Standard Admin", async () => {
      const res = await request(app)
        .delete(`/api/v1/admin/users/${standardAdminId}`)
        .set("Authorization", `Bearer ${headAdminToken}`);
      expect(res.statusCode).toBe(200);

      const dbUser = await User.findById(standardAdminId);
      expect(dbUser).toBeNull();
    });
  });

  // ==========================================
  // 3. SUBDOMAIN VALIDATION RULES
  // ==========================================
  describe("University Subdomain Validation", () => {
    test("Should reject creation if email doesn't end with nu.edu.pk", async () => {
      const res = await request(app)
        .post("/api/v1/admin/users/create")
        .set("Authorization", `Bearer ${headAdminToken}`)
        .send({
          name: "Invalid Student",
          email: "student@gmail.com",
          role: "STUDENT"
        });
      expect(res.statusCode).toBe(400);
      expect(res.body.message).toBe("University Domain Required");
    });

    test("Should reject Head Admin creation if email doesn't end with nu.edu.pk", async () => {
      const res = await request(app)
        .post("/api/v1/superadmin/head-admin/create")
        .set("Authorization", `Bearer ${superAdminToken}`)
        .send({
          name: "Invalid Head",
          email: "head@gmail.com"
        });
      expect(res.statusCode).toBe(400);
      expect(res.body.message).toBe("University Domain Required");
    });
  });
});
