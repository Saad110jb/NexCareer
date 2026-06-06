const request = require("supertest");
const mongoose = require("mongoose");
const path = require("path");

// Load .env
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const app = require("../app");
const User = require("../models/User");

describe("Super Admin Scraper & Scheduler Controls Integration Tests", () => {
  jest.setTimeout(90000);

  const superadminEmail = "dev-scheduler-root@nexcareer.com";
  const superadminPassword = "schedulerRootPassword123";
  let superadminToken;

  const adminEmail = "admin-scheduler@nu.edu.pk";
  const adminPassword = "password123";
  let adminToken;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGO_URI);
    }
    // Clean up test data
    await User.deleteMany({ email: { $in: [superadminEmail, adminEmail] } });

    // Register superadmin
    await request(app)
      .post("/api/v1/superadmin/register")
      .send({
        name: "Scheduler Root",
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
    await mongoose.connection.close();
  });

  describe("GET /api/v1/superadmin/scraper/status", () => {
    test("Should allow Super Admin to fetch scraper and model status", async () => {
      const res = await request(app)
        .get("/api/v1/superadmin/scraper/status")
        .set("Authorization", `Bearer ${superadminToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.scraperState).toBeDefined();
      expect(res.body.modelState).toBeDefined();
      expect(res.body.schedulerStatus).toBeDefined();
      expect(res.body.logs).toBeDefined();
      expect(Array.isArray(res.body.logs)).toBe(true);
    });

    test("Should deny non-Super Admin (regular Admin) access to status", async () => {
      const res = await request(app)
        .get("/api/v1/superadmin/scraper/status")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.statusCode).toBe(403);
    });
  });

  describe("POST /api/v1/superadmin/scraper/schedule", () => {
    test("Should successfully update automatic job schedule with a valid cron", async () => {
      const newCron = "0 */3 * * *"; // every 3 hours
      const res = await request(app)
        .post("/api/v1/superadmin/scraper/schedule")
        .set("Authorization", `Bearer ${superadminToken}`)
        .send({ expression: newCron });

      expect(res.statusCode).toBe(200);
      expect(res.body.schedule.expression).toBe(newCron);
      expect(res.body.schedule.started).toBe(true);
    });

    test("Should reject update with an invalid cron expression", async () => {
      const invalidCron = "invalid-cron-string";
      const res = await request(app)
        .post("/api/v1/superadmin/scraper/schedule")
        .set("Authorization", `Bearer ${superadminToken}`)
        .send({ expression: invalidCron });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toContain("Invalid cron expression");
    });

    test("Should deny regular Admin from updating schedule", async () => {
      const res = await request(app)
        .post("/api/v1/superadmin/scraper/schedule")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ expression: "0 */6 * * *" });

      expect(res.statusCode).toBe(403);
    });
  });

  describe("POST /api/v1/superadmin/scraper/run-now", () => {
    test("Should trigger manual scraper execution override", async () => {
      const res = await request(app)
        .post("/api/v1/superadmin/scraper/run-now")
        .set("Authorization", `Bearer ${superadminToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.message).toContain("Manual harvest override complete");
      expect(res.body.result.recordsInserted).toBeDefined();
    });

    test("Should deny regular Admin from triggering scraper", async () => {
      const res = await request(app)
        .post("/api/v1/superadmin/scraper/run-now")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.statusCode).toBe(403);
    });
  });

  describe("POST /api/v1/superadmin/model/retrain", () => {
    test("Should trigger simulated BERT model retraining", async () => {
      const res = await request(app)
        .post("/api/v1/superadmin/model/retrain")
        .set("Authorization", `Bearer ${superadminToken}`)
        .send({ epochs: 3 });

      expect(res.statusCode).toBe(200);
      expect(res.body.message).toContain("BERT skill matching model retrained successfully");
      expect(res.body.result.accuracy).toBeDefined();
    });

    test("Should deny regular Admin from triggering retraining", async () => {
      const res = await request(app)
        .post("/api/v1/superadmin/model/retrain")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ epochs: 3 });

      expect(res.statusCode).toBe(403);
    });
  });
});
