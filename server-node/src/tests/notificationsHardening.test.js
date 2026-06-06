const request = require("supertest");
const mongoose = require("mongoose");
const path = require("path");

require("dotenv").config({ path: path.join(__dirname, "../.env") });

const app = require("../app");
const User = require("../models/User");
const Notification = require("../models/Notification");
const AuditLog = require("../models/AuditLog");
const SystemConfig = require("../models/SystemConfig");
const configService = require("../services/configService");

describe("Notifications System & Audit Log Search Integration Tests", () => {
  jest.setTimeout(30000);

  const superadminEmail = "notif-root@nexcareer.com";
  const superadminPassword = "notifRootPassword123";
  let superadminToken;
  let superadminId;

  const studentEmail = "notif-student@nu.edu.pk";
  const studentPassword = "studentPassword123";
  let studentToken;
  let studentId;

  const counselorEmail = "notif-counselor@nu.edu.pk";
  const counselorPassword = "counselorPassword123";
  let counselorToken;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGO_URI);
    }

    // Clean up existing test data
    await User.deleteMany({ email: { $in: [superadminEmail, studentEmail, counselorEmail] } });
    await Notification.deleteMany({});
    await AuditLog.deleteMany({});
    await SystemConfig.deleteMany({});
    configService.clearCache();

    // Register superadmin
    await request(app)
      .post("/api/v1/superadmin/register")
      .send({
        name: "Notification Root",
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
    superadminId = saLogin.body.user ? saLogin.body.user.id : null;

    // Register Student
    const bcrypt = require("bcryptjs");
    const Student = require("../models/Student");
    const hashedPass = await bcrypt.hash(studentPassword, 10);
    const newStudent = await Student.create({
      fullName: "Notif Student",
      email: studentEmail,
      passwordHash: hashedPass,
      role: "STUDENT",
      isApproved: true,
      notificationSettings: {
        NEW_ELECTIVES: true,
        SYSTEM_ALERTS: true
      }
    });
    studentId = newStudent._id;

    const studentLogin = await request(app)
      .post("/api/auth/login")
      .send({
        email: studentEmail,
        password: studentPassword
      });
    studentToken = studentLogin.body.token;

    // Register Counselor
    const Counsler = require("../models/Counsler");
    const hashedCounselorPass = await bcrypt.hash(counselorPassword, 10);
    await Counsler.create({
      fullName: "Notif Counselor",
      email: counselorEmail,
      passwordHash: hashedCounselorPass,
      role: "COUNSELOR",
      isApproved: true,
      specialization: "Career Services",
      notificationSettings: {
        COUNSELOR_ALERTS: true,
        SYSTEM_ALERTS: true
      }
    });

    const counselorLogin = await request(app)
      .post("/api/auth/login")
      .send({
        email: counselorEmail,
        password: counselorPassword
      });
    counselorToken = counselorLogin.body.token;
  });

  afterAll(async () => {
    await User.deleteMany({ email: { $in: [superadminEmail, studentEmail, counselorEmail] } });
    await Notification.deleteMany({});
    await AuditLog.deleteMany({});
    await SystemConfig.deleteMany({});
    configService.clearCache();
    await mongoose.connection.close();
  });

  describe("Notification Settings Preferences", () => {
    test("Should correctly retrieve default notification settings", async () => {
      const res = await request(app)
        .get("/api/profile/notification-settings")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.NEW_ELECTIVES).toBe(true);
      expect(res.body.SYSTEM_ALERTS).toBe(true);
    });

    test("Should successfully update notification preferences", async () => {
      const updateRes = await request(app)
        .put("/api/profile/notification-settings")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({
          NEW_ELECTIVES: false,
          SYSTEM_ALERTS: true
        });

      expect(updateRes.statusCode).toBe(200);
      expect(updateRes.body.settings.NEW_ELECTIVES).toBe(false);

      // Verify DB change
      const verifyRes = await request(app)
        .get("/api/profile/notification-settings")
        .set("Authorization", `Bearer ${studentToken}`);
      expect(verifyRes.body.NEW_ELECTIVES).toBe(false);

      // Reset settings back to true for trigger tests
      await request(app)
        .put("/api/profile/notification-settings")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({
          NEW_ELECTIVES: true,
          SYSTEM_ALERTS: true
        });
    });
  });

  describe("Automatic Notification Triggers & Server Logging", () => {
    test("Toggling system feature flags should create audit log and notify active users", async () => {
      // Initialize System Config using upsert to prevent E11000 duplicate keys
      await SystemConfig.findOneAndUpdate({ key: "default" }, { AI_CHAT: false }, { upsert: true, new: true });
      configService.clearCache();

      const res = await request(app)
        .put("/api/v1/superadmin/system/flags")
        .set("Authorization", `Bearer ${superadminToken}`)
        .send({
          AI_CHAT: true
        });

      expect(res.statusCode).toBe(200);

      // 1. Audit Log should be created
      const auditLogs = await AuditLog.find({ eventDescription: /Updated system feature flags/ });
      expect(auditLogs.length).toBe(1);
      expect(auditLogs[0].eventDescription).toContain("AI_CHAT changed from false to true");

      // 2. Student notification should be created
      const studentNotifs = await Notification.find({ recipient: studentId, message: /AI Career Advisor/ });
      expect(studentNotifs.length).toBe(1);
      expect(studentNotifs[0].message).toContain("AI Career Advisor features are now online and available!");
    });

    test("Manually registering an external course should notify students", async () => {
      const courseRes = await request(app)
        .post("/api/v1/superadmin/external-courses/manual")
        .set("Authorization", `Bearer ${superadminToken}`)
        .send({
          title: "Premium AI Orchestration",
          platform: "Udemy",
          enrollmentLink: "https://udemy.com/ai-orch",
          matchedSkills: ["AI", "LLM"],
          description: "Manual course provisioning test"
        });

      expect(courseRes.statusCode).toBe(201);

      // Check if student received elective match notification
      const courseNotif = await Notification.find({
        recipient: studentId,
        type: "ELECTIVE_MATCH",
        message: /Premium AI Orchestration/
      });
      expect(courseNotif.length).toBe(1);
    });

    test("Key rotation should notify all active users and invalidate sessions", async () => {
      const rotateRes = await request(app)
        .post("/api/v1/superadmin/security/rotate-keys")
        .set("Authorization", `Bearer ${superadminToken}`);

      expect(rotateRes.statusCode).toBe(200);

      // Student notification about key rotation
      const rotationNotif = await Notification.find({
        recipient: studentId,
        message: /System security keys were rotated/
      });
      expect(rotationNotif.length).toBe(1);

      // Re-acquire fresh valid tokens to continue subsequent tests because the rotation invalidated current tokens
      const saLogin = await request(app)
        .post("/api/v1/superadmin/login")
        .send({
          email: superadminEmail,
          password: superadminPassword
        });
      superadminToken = saLogin.body.token;

      const studentLogin = await request(app)
        .post("/api/auth/login")
        .send({
          email: studentEmail,
          password: studentPassword
        });
      studentToken = studentLogin.body.token;
    });
  });

  describe("Notifications Inbox Popover & Regex Search Filtering", () => {
    test("Should search and filter notification alerts", async () => {
      // 1. Fetch all notifications (no search query)
      const listAll = await request(app)
        .get("/api/notifications")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(listAll.statusCode).toBe(200);
      expect(listAll.body.length).toBeGreaterThan(0);

      // 2. Search for "Orchestration"
      const listSearch1 = await request(app)
        .get("/api/notifications?search=Orchestration")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(listSearch1.statusCode).toBe(200);
      expect(listSearch1.body.length).toBe(1);
      expect(listSearch1.body[0].message).toContain("Premium AI Orchestration");

      // 3. Search for a non-existent phrase
      const listSearch2 = await request(app)
        .get("/api/notifications?search=nonexistenttermxyz")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(listSearch2.statusCode).toBe(200);
      expect(listSearch2.body.length).toBe(0);
    });

    test("Should mark notifications as read", async () => {
      const list = await request(app)
        .get("/api/notifications?unreadOnly=true")
        .set("Authorization", `Bearer ${studentToken}`);
      
      const unreadCountBefore = list.body.length;
      expect(unreadCountBefore).toBeGreaterThan(0);

      const notifId = list.body[0]._id;

      // Mark single notification as read
      const readRes = await request(app)
        .put(`/api/notifications/${notifId}/read`)
        .set("Authorization", `Bearer ${studentToken}`);

      expect(readRes.statusCode).toBe(200);
      expect(readRes.body.success).toBe(true);

      const listAfter = await request(app)
        .get("/api/notifications?unreadOnly=true")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(listAfter.body.length).toBe(unreadCountBefore - 1);
    });
  });

  describe("Audit Log Query Search", () => {
    test("Should search audit logs by actorRole, eventDescription, or actorRef info", async () => {
      // Fetch all logs
      const allLogs = await request(app)
        .get("/api/v1/superadmin/audit-logs")
        .set("Authorization", `Bearer ${superadminToken}`);
      
      expect(allLogs.statusCode).toBe(200);
      expect(allLogs.body.length).toBeGreaterThan(0);

      // 1. Search by event description term
      const searchRes1 = await request(app)
        .get("/api/v1/superadmin/audit-logs?search=rotated%20system%20keys")
        .set("Authorization", `Bearer ${superadminToken}`);
      
      expect(searchRes1.statusCode).toBe(200);
      expect(searchRes1.body.length).toBeGreaterThan(0);

      // 2. Search by actor name
      const searchRes2 = await request(app)
        .get("/api/v1/superadmin/audit-logs?search=Notification%20Root")
        .set("Authorization", `Bearer ${superadminToken}`);
      
      expect(searchRes2.statusCode).toBe(200);
      expect(searchRes2.body.length).toBeGreaterThan(0);
      expect(searchRes2.body[0].actorRef.fullName).toBe("Notification Root");
    });
  });
});
