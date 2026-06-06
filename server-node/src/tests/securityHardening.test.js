const request = require("supertest");
const mongoose = require("mongoose");
const path = require("path");

require("dotenv").config({ path: path.join(__dirname, "../.env") });

const app = require("../app");
const User = require("../models/User");
const SystemConfig = require("../models/SystemConfig");
const configService = require("../services/configService");

describe("Security Hardening & Session Key Rotation Integration Tests", () => {
  jest.setTimeout(30000);

  const superadminEmail = "sec-root@nexcareer.com";
  const superadminPassword = "secRootPassword123";
  let superadminToken;
  let superadminId;

  const testStudentEmail = "sec-student@nu.edu.pk";
  const testStudentPassword = "password123";

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGO_URI);
    }

    // Clean up existing test data
    await User.deleteMany({ email: { $in: [superadminEmail, testStudentEmail] } });
    await SystemConfig.deleteMany({});
    configService.clearCache();

    // Register superadmin
    await request(app)
      .post("/api/v1/superadmin/register")
      .send({
        name: "Security Root",
        email: superadminEmail,
        password: superadminPassword
      });

    const saLogin = await request(app)
      .post("/api/v1/superadmin/login")
      .send({
        email: superadminEmail,
        password: superadminPassword
      });
    console.log("--- DEBUG SALOGIN BODY ---", saLogin.statusCode, saLogin.body);
    superadminToken = saLogin.body.token;
    superadminId = saLogin.body.user ? saLogin.body.user.id : null;

    // Create a student account
    const bcrypt = require("bcryptjs");
    const Student = require("../models/Student");
    const hashedPass = await bcrypt.hash(testStudentPassword, 10);
    await Student.create({
      fullName: "Security Student",
      email: testStudentEmail,
      passwordHash: hashedPass,
      role: "STUDENT",
      isApproved: true
    });
  });

  afterAll(async () => {
    await User.deleteMany({ email: { $in: [superadminEmail, testStudentEmail] } });
    await SystemConfig.deleteMany({});
    configService.clearCache();
    await mongoose.connection.close();
  });

  describe("Dynamic Session Key Rotation (JWT Salt Invalidation)", () => {
    test("Should successfully execute API calls with currently active token", async () => {
      const res = await request(app)
        .get("/api/v1/superadmin/system/flags")
        .set("Authorization", `Bearer ${superadminToken}`);

      expect(res.statusCode).toBe(200);
    });

    test("Should rotate keys, incrementing JWT_SALT_VERSION and invalidating the active token", async () => {
      // 1. Trigger key rotation
      const rotateRes = await request(app)
        .post("/api/v1/superadmin/security/rotate-keys")
        .set("Authorization", `Bearer ${superadminToken}`);

      expect(rotateRes.statusCode).toBe(200);
      expect(rotateRes.body.success).toBe(true);
      expect(rotateRes.body.saltVersion).toBeGreaterThan(1);

      // 2. Accessing system flags with old token should now fail with 401 Unauthorized
      const flagsRes = await request(app)
        .get("/api/v1/superadmin/system/flags")
        .set("Authorization", `Bearer ${superadminToken}`);

      expect(flagsRes.statusCode).toBe(401);
      expect(flagsRes.body.message).toContain("Session invalidated");
    });

    test("Should allow user to log back in and receive a new token with updated salt version", async () => {
      // 1. Re-authenticate
      const saLogin = await request(app)
        .post("/api/v1/superadmin/login")
        .send({
          email: superadminEmail,
          password: superadminPassword
        });

      expect(saLogin.statusCode).toBe(200);
      const newToken = saLogin.body.token;
      expect(newToken).not.toBe(superadminToken);

      // 2. Perform request with new token (should succeed)
      const flagsRes = await request(app)
        .get("/api/v1/superadmin/system/flags")
        .set("Authorization", `Bearer ${newToken}`);

      expect(flagsRes.statusCode).toBe(200);
      superadminToken = newToken; // Update active token for next tests
    });
  });

  describe("Locked User Accounts Management Console", () => {
    test("Should correctly fetch list of locked accounts", async () => {
      // 1. Lock student account manually for testing
      await User.findOneAndUpdate(
        { email: testStudentEmail },
        {
          loginAttempts: 5,
          lockUntil: Date.now() + 10 * 60 * 1000 // locked for 10 minutes
        }
      );

      // 2. Fetch locked accounts via superadmin
      const lockedRes = await request(app)
        .get("/api/v1/superadmin/security/locked-users")
        .set("Authorization", `Bearer ${superadminToken}`);

      expect(lockedRes.statusCode).toBe(200);
      expect(Array.isArray(lockedRes.body)).toBe(true);
      expect(lockedRes.body.length).toBeGreaterThan(0);
      expect(lockedRes.body[0].email).toBe(testStudentEmail);

      // 3. Unlock student account via superadmin endpoint
      const unlockRes = await request(app)
        .put(`/api/v1/superadmin/unlock-user/${lockedRes.body[0]._id}`)
        .set("Authorization", `Bearer ${superadminToken}`);

      expect(unlockRes.statusCode).toBe(200);
      expect(unlockRes.body.message).toContain("successfully unlocked");

      // 4. Verify account is no longer locked
      const updatedLockedRes = await request(app)
        .get("/api/v1/superadmin/security/locked-users")
        .set("Authorization", `Bearer ${superadminToken}`);

      expect(updatedLockedRes.statusCode).toBe(200);
      expect(updatedLockedRes.body.find(u => u.email === testStudentEmail)).toBeUndefined();
    });
  });

  describe("NoSQL Input Sanitization Protection", () => {
    test("Should sanitize request parameters against operator injection", async () => {
      // Attempt login with query operator injection payload
      const loginRes = await request(app)
        .post("/api/auth/login")
        .send({
          email: { $ne: "" },
          password: "any"
        });

      // It should either sanitize/reject or fail to authenticate because operator gets converted/sanitized
      expect(loginRes.statusCode).not.toBe(200);
    });
  });
});
