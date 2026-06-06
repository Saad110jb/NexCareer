const request = require("supertest");
const mongoose = require("mongoose");
const path = require("path");

require("dotenv").config({ path: path.join(__dirname, "../.env") });

const app = require("../app");
const User = require("../models/User");
const SystemConfig = require("../models/SystemConfig");
const configService = require("../services/configService");

describe("System Feature Flags Configuration Integration Tests", () => {
  jest.setTimeout(30000);

  const superadminEmail = "dev-flags-root@nexcareer.com";
  const superadminPassword = "flagsRootPassword123";
  let superadminToken;

  const adminEmail = "admin-flags@nu.edu.pk";
  const adminPassword = "password123";
  let adminToken;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGO_URI);
    }

    // Clean up test data
    await User.deleteMany({ email: { $in: [superadminEmail, adminEmail] } });
    await SystemConfig.deleteMany({}); // Start fresh
    configService.clearCache();        // Clear cache

    // Register superadmin
    await request(app)
      .post("/api/v1/superadmin/register")
      .send({
        name: "Flags Root",
        email: superadminEmail,
        password: superadminPassword
      });

    const saLogin = await request(app)
      .post("/api/v1/superadmin/login")
      .send({
        email: superadminEmail,
        password: superadminPassword
      });
    superadminToken = saLogin.body.token;

    // Register standard admin
    const bcrypt = require("bcryptjs");
    const Admin = require("../models/Admin");
    const hashedAdminPass = await bcrypt.hash(adminPassword, 10);
    await Admin.create({
      fullName: "Flags Admin",
      email: adminEmail,
      passwordHash: hashedAdminPass,
      role: "ADMIN",
      department: "Computer Science",
      isApproved: true
    });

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
    await SystemConfig.deleteMany({});
    configService.clearCache();
    await mongoose.connection.close();
  });

  describe("GET /api/v1/superadmin/system/flags", () => {
    test("Should allow Super Admin to fetch feature flags and return default values", async () => {
      const res = await request(app)
        .get("/api/v1/superadmin/system/flags")
        .set("Authorization", `Bearer ${superadminToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.AI_CHAT).toBe(true);
      expect(res.body.ASSESSMENT_LAB).toBe(true);
      expect(res.body.EXTERNAL_COURSES).toBe(true);
      expect(res.body.PAYMENTS).toBe(false);
    });

    test("Should reject regular Admin access to fetch flags", async () => {
      const res = await request(app)
        .get("/api/v1/superadmin/system/flags")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.statusCode).toBe(403);
    });
  });

  describe("PUT /api/v1/superadmin/system/flags", () => {
    test("Should allow Super Admin to modify feature flags dynamically and update in-memory cache", async () => {
      const updates = { PAYMENTS: true, AI_CHAT: false };

      const resPut = await request(app)
        .put("/api/v1/superadmin/system/flags")
        .set("Authorization", `Bearer ${superadminToken}`)
        .send(updates);

      expect(resPut.statusCode).toBe(200);
      expect(resPut.body.flags.PAYMENTS).toBe(true);
      expect(resPut.body.flags.AI_CHAT).toBe(false);

      // Verify subsequent GET fetches updated flags from the cache
      const resGet = await request(app)
        .get("/api/v1/superadmin/system/flags")
        .set("Authorization", `Bearer ${superadminToken}`);

      expect(resGet.statusCode).toBe(200);
      expect(resGet.body.PAYMENTS).toBe(true);
      expect(resGet.body.AI_CHAT).toBe(false);

      // Verify directly from Database document matches cache values
      const dbDoc = await SystemConfig.findOne({ key: "default" });
      expect(dbDoc.PAYMENTS).toBe(true);
      expect(dbDoc.AI_CHAT).toBe(false);
    });

    test("Should reject regular Admin requests to modify feature flags", async () => {
      const resPut = await request(app)
        .put("/api/v1/superadmin/system/flags")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ PAYMENTS: false });

      expect(resPut.statusCode).toBe(403);
    });

    test("Should ignore invalid configuration fields in payload", async () => {
      const payload = { INVALID_FLAG: true, PAYMENTS: false };

      const resPut = await request(app)
        .put("/api/v1/superadmin/system/flags")
        .set("Authorization", `Bearer ${superadminToken}`)
        .send(payload);

      expect(resPut.statusCode).toBe(200);
      expect(resPut.body.flags.INVALID_FLAG).toBeUndefined();
      expect(resPut.body.flags.PAYMENTS).toBe(false);
    });
  });
});
