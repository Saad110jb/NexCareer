const request = require("supertest");
const mongoose = require("mongoose");
const path = require("path");

require("dotenv").config({ path: path.join(__dirname, "../.env") });

const app = require("../app");
const User = require("../models/User");
const AuditLog = require("../models/AuditLog");
const Student = require("../models/Student");
const Counsler = require("../models/Counsler");

describe("Audit Logging Framework Integration Tests", () => {
  jest.setTimeout(30000);

  const superadminEmail = "dev-audit-root@nexcareer.com";
  const superadminPassword = "auditRootPassword123";
  let superadminToken;
  let superadminId;

  const adminEmail = "admin-audit@nu.edu.pk";
  const adminPassword = "password123";
  let adminToken;

  const counselorEmail = "counselor-audit@nu.edu.pk";
  const counselorPassword = "password123";
  let counselorToken;
  let counselorId;

  const studentEmail = "student-audit@nu.edu.pk";
  const studentPassword = "password123";
  let studentToken;
  let studentId;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGO_URI);
    }

    // Clean up test data
    const emailsToClean = [superadminEmail, adminEmail, counselorEmail, studentEmail];
    await User.deleteMany({ email: { $in: emailsToClean } });
    await AuditLog.deleteMany({}); // Start with clean audit logs for predictable assertions

    // 1. Create Super Admin
    await request(app)
      .post("/api/v1/superadmin/register")
      .send({
        name: "Audit Root",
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
    superadminId = saLogin.body.user.id;

    // 2. Create Admin
    const bcrypt = require("bcryptjs");
    const Admin = require("../models/Admin");
    const hashedAdminPass = await bcrypt.hash(adminPassword, 10);
    await Admin.create({
      fullName: "Audit Admin",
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

    // 3. Create Counselor
    const hashedCounselorPass = await bcrypt.hash(counselorPassword, 10);
    const counselorObj = await Counsler.create({
      fullName: "Audit Counselor",
      email: counselorEmail,
      passwordHash: hashedCounselorPass,
      role: "COUNSELOR",
      specialization: "Data Science",
      isApproved: true
    });
    counselorId = counselorObj._id.toString();

    const counselorLogin = await request(app)
      .post("/api/auth/login")
      .send({
        email: counselorEmail,
        password: counselorPassword
      });
    counselorToken = counselorLogin.body.token;

    // 4. Create Student
    const hashedStudentPass = await bcrypt.hash(studentPassword, 10);
    const studentObj = await Student.create({
      fullName: "Audit Student",
      email: studentEmail,
      passwordHash: hashedStudentPass,
      role: "STUDENT",
      isApproved: true,
      assignedCounselor: counselorObj._id,
      academicRepository: { cgpa: 3.8, currentSemester: 6 }
    });
    studentId = studentObj._id.toString();

    // Link student to counselor
    await Counsler.findByIdAndUpdate(counselorObj._id, {
      $push: { assignedStudents: studentObj._id }
    });

    const studentLogin = await request(app)
      .post("/api/auth/login")
      .send({
        email: studentEmail,
        password: studentPassword
      });
    studentToken = studentLogin.body.token;
  });

  afterAll(async () => {
    const emailsToClean = [superadminEmail, adminEmail, counselorEmail, studentEmail];
    await User.deleteMany({ email: { $in: emailsToClean } });
    await AuditLog.deleteMany({});
    await mongoose.connection.close();
  });

  describe("API Access Restrictions (RBAC)", () => {
    test("Should allow Super Admin to retrieve audit logs", async () => {
      const res = await request(app)
        .get("/api/v1/superadmin/audit-logs")
        .set("Authorization", `Bearer ${superadminToken}`);

      expect(res.statusCode).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    test("Should allow Department Admin to retrieve audit logs", async () => {
      const res = await request(app)
        .get("/api/v1/superadmin/audit-logs")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.statusCode).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    test("Should deny Student access to retrieve audit logs", async () => {
      const res = await request(app)
        .get("/api/v1/superadmin/audit-logs")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(res.statusCode).toBe(403);
    });

    test("Should deny Counselor access to retrieve audit logs", async () => {
      const res = await request(app)
        .get("/api/v1/superadmin/audit-logs")
        .set("Authorization", `Bearer ${counselorToken}`);

      expect(res.statusCode).toBe(403);
    });
  });

  describe("Log Immutability Constraints", () => {
    test("Should not expose modification (PUT/PATCH) endpoints for audit logs", async () => {
      const resPut = await request(app)
        .put("/api/v1/superadmin/audit-logs")
        .set("Authorization", `Bearer ${superadminToken}`)
        .send({ eventDescription: "malicious edit" });

      const resPatch = await request(app)
        .patch("/api/v1/superadmin/audit-logs")
        .set("Authorization", `Bearer ${superadminToken}`)
        .send({ eventDescription: "malicious edit" });

      expect([404, 405]).toContain(resPut.statusCode);
      expect([404, 405]).toContain(resPatch.statusCode);
    });

    test("Should not expose deletion (DELETE) endpoints for audit logs", async () => {
      const resDelete = await request(app)
        .delete("/api/v1/superadmin/audit-logs")
        .set("Authorization", `Bearer ${superadminToken}`);

      expect([404, 405]).toContain(resDelete.statusCode);
    });
  });

  describe("Automated System Event Interception", () => {
    test("Should log 'Created counselor account' when admin creates counselor", async () => {
      const targetEmail = "onboard-counselor-test@nu.edu.pk";
      await request(app)
        .post("/api/v1/admin/users/create")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Onboard Counselor Test",
          email: targetEmail,
          role: "COUNSELOR"
        });

      // Query audit logs to confirm insertion
      const logs = await AuditLog.find().sort({ createdAt: -1 });
      const foundEntry = logs.find(log => log.eventDescription === "Created counselor account");
      expect(foundEntry).toBeDefined();
      expect(foundEntry.actorRole).toBe("ADMIN");

      // Clean up newly created user
      await User.deleteOne({ email: targetEmail });
    });

    test("Should log 'Changed network access policy' when whitelisting university email", async () => {
      await request(app)
        .post("/api/v1/superadmin/whitelist")
        .set("Authorization", `Bearer ${superadminToken}`)
        .send({
          emailList: [{ email: "whitelist-audit-test@nu.edu.pk" }]
        });

      const logs = await AuditLog.find().sort({ createdAt: -1 });
      const foundEntry = logs.find(log => log.eventDescription === "Changed network access policy");
      expect(foundEntry).toBeDefined();
      expect(foundEntry.actorRole).toBe("SUPER_ADMIN");
    });

    test("Should log 'Opened student file <studentIdentifier>' when counselor reviews student intelligence", async () => {
      const res = await request(app)
        .get(`/api/v1/counselor/students/${studentId}/intelligence`)
        .set("Authorization", `Bearer ${counselorToken}`);

      expect(res.statusCode).toBe(200);

      const logs = await AuditLog.find().sort({ createdAt: -1 });
      // Email prefix of student-audit@nu.edu.pk should yield studentIdentifier = STUDENT-AUDIT
      const expectedEventDescription = "Opened student file STUDENT-AUDIT";
      const foundEntry = logs.find(log => log.eventDescription === expectedEventDescription);
      expect(foundEntry).toBeDefined();
      expect(foundEntry.actorRole).toBe("COUNSELOR");
    });
  });
});
