const request = require("supertest");
const mongoose = require("mongoose");
const path = require("path");

// Load .env
require("dotenv").config({ path: path.join(__dirname, "../.env") });

// Mock Google Generative AI SDK
const mockEmbedContent = jest.fn().mockResolvedValue({
  embedding: {
    values: new Array(768).fill(0.125)
  }
});

const mockGetGenerativeModel = jest.fn().mockReturnValue({
  embedContent: mockEmbedContent
});

jest.mock("@google/generative-ai", () => {
  return {
    GoogleGenerativeAI: jest.fn().mockImplementation(() => {
      return {
        getGenerativeModel: mockGetGenerativeModel
      };
    })
  };
});

// Mock pdf-parse to convert incoming buffers directly to string for testing
jest.mock("pdf-parse", () => {
  return jest.fn().mockImplementation((buffer) => {
    return Promise.resolve({
      text: buffer.toString("utf-8")
    });
  });
});

const app = require("../app");
const User = require("../models/User");
const Course = require("../models/Course");
const Domain = require("../models/Domain");
const Tag = require("../models/Tag");

// Ensure discriminator models are registered
require("../models/Admin");
require("../models/Student");

describe("Admin Course & Domain/Tag Management Integration Tests", () => {
  jest.setTimeout(30000);

  const adminEmail = "test.admin@nu.edu.pk";
  const studentEmail = "test.student@nu.edu.pk";
  const authPassword = "securePassword123";

  let adminToken;
  let studentToken;
  let testDomainId;
  let testTagId;
  let testCourseId;

  beforeAll(async () => {
    process.env.GEMINI_API_KEY = "mock-api-key";
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGO_URI);
    }
    // Clean up test data
    await User.deleteMany({ email: { $in: [adminEmail, studentEmail] } });
    await Course.deleteMany({ courseCode: "CS-499" });
    await Domain.deleteMany({});
    await Tag.deleteMany({});

    // Register & Login Admin
    await request(app)
      .post("/api/auth/register")
      .send({
        name: "Test Admin",
        email: adminEmail,
        password: authPassword,
        role: "ADMIN"
      });

    const adminLogin = await request(app)
      .post("/api/auth/login")
      .send({
        email: adminEmail,
        password: authPassword
      });
    adminToken = adminLogin.body.token;

    // Register & Login Student (to verify role security)
    await request(app)
      .post("/api/auth/register")
      .send({
        name: "Test Student",
        email: studentEmail,
        password: authPassword,
        role: "STUDENT"
      });

    const studentLogin = await request(app)
      .post("/api/auth/login")
      .send({
        email: studentEmail,
        password: authPassword
      });
    studentToken = studentLogin.body.token;
  });

  afterAll(async () => {
    // Clean up test data and close connection
    await User.deleteMany({ email: { $in: [adminEmail, studentEmail] } });
    await Course.deleteMany({ courseCode: "CS-499" });
    await Domain.deleteMany({});
    await Tag.deleteMany({});
    await mongoose.connection.close();
  });

  // ==========================================
  // 1. SECURITY & ACCESS CONTROL
  // ==========================================
  describe("RBAC Role Security Verification", () => {
    test("Should reject Course creation for unauthorized guests", async () => {
      const res = await request(app)
        .post("/api/v1/admin/courses")
        .send({ courseCode: "CS-499", title: "Unsecured Course", description: "Test" });
      expect(res.statusCode).toBe(403); // Access denied. No token provided
    });

    test("Should reject Domain creation for Students (forbidden role)", async () => {
      const res = await request(app)
        .post("/api/v1/admin/domains")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ name: "Student Hacked Track" });
      expect(res.statusCode).toBe(403); // Forbidden: Access Denied
    });
  });

  // ==========================================
  // 2. DOMAIN & TAG OPERATIONS (TAXONOMY)
  // ==========================================
  describe("Taxonomy Management (Domains & Tags)", () => {
    test("Should allow Admin to create academic Domain", async () => {
      const res = await request(app)
        .post("/api/v1/admin/domains")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Artificial Intelligence",
          description: "Tracks relating to Machine Learning, Deep Learning, and NLP"
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.domain).toHaveProperty("_id");
      expect(res.body.domain.name).toBe("Artificial Intelligence");
      
      testDomainId = res.body.domain._id;
    });

    test("Should reject duplicate Domain creation", async () => {
      const res = await request(app)
        .post("/api/v1/admin/domains")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "Artificial Intelligence" });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toContain("already exists");
    });

    test("Should allow Admin to create Interest Tag nested under Domain", async () => {
      const res = await request(app)
        .post("/api/v1/admin/tags")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Large Language Models",
          domain: testDomainId,
          description: "RAG, SBERT, Vector Search, and Prompt Engineering"
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.tag).toHaveProperty("_id");
      expect(res.body.tag.name).toBe("Large Language Models");
      expect(res.body.tag.domain).toBe(testDomainId);

      testTagId = res.body.tag._id;
    });

    test("Should reject Tag creation with invalid/missing Domain ref", async () => {
      const invalidDomId = new mongoose.Types.ObjectId();
      const res = await request(app)
        .post("/api/v1/admin/tags")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Faulty Tag",
          domain: invalidDomId
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toContain("Mapped domain does not exist");
    });
  });

  // ==========================================
  // 3. COURSE OPERATIONS & METADATA VALIDATION
  // ==========================================
  describe("Course Lifecycle & Metadata Validation", () => {
    test("Should successfully create a Course and auto-populate legacy tags and references", async () => {
      const res = await request(app)
        .post("/api/v1/admin/courses")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          courseCode: "CS-499",
          title: "Introduction to LLMs & RAG",
          creditHours: 3,
          description: "Covers Transformers, Vector DBs, SBERT embeddings, and Retrieval Augmented Generation.",
          domains: [testDomainId],
          interestTags: [testTagId]
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.newCourse).toHaveProperty("_id");
      expect(res.body.newCourse.courseCode).toBe("CS-499");
      expect(res.body.newCourse.domains).toContain(testDomainId);
      expect(res.body.newCourse.interestTags).toContain(testTagId);
      
      // Backward Compatibility check: legacy string-based 'tags' should contain tag name
      expect(res.body.newCourse.tags).toContain("Large Language Models");
      
      testCourseId = res.body.newCourse._id;
    });

    test("Should reject Course creation with duplicate Course Code", async () => {
      const res = await request(app)
        .post("/api/v1/admin/courses")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          courseCode: "CS-499",
          title: "Another LLM Course",
          description: "Some duplicate details"
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toContain("already exists");
    });

    test("Should reject Course creation with non-existent Domain ObjectId", async () => {
      const faultyDomainId = new mongoose.Types.ObjectId();
      const res = await request(app)
        .post("/api/v1/admin/courses")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          courseCode: "CS-101-FAULTY",
          title: "Faulty domains check",
          description: "Valid description details",
          domains: [faultyDomainId]
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toContain("does not exist");
    });

    test("Should successfully parse uploaded PDF syllabus and generate 768-dimensional embeddings", async () => {
      const mockPdfContent = "This is a detailed syllabus of Artificial Intelligence course, covering search algorithms, neural networks and RAG.";
      
      const res = await request(app)
        .post("/api/v1/admin/courses")
        .set("Authorization", `Bearer ${adminToken}`)
        .field("courseCode", "CS-499-PDF")
        .field("title", "AI Syllabus Course")
        .field("creditHours", 3)
        .field("description", "A placeholder description")
        .field("domains", JSON.stringify([testDomainId]))
        .field("interestTags", JSON.stringify([testTagId]))
        .attach("syllabus", Buffer.from(mockPdfContent), "syllabus.pdf");

      expect(res.statusCode).toBe(201);
      expect(res.body.newCourse).toHaveProperty("_id");
      expect(res.body.newCourse.courseCode).toBe("CS-499-PDF");
      
      // Verify text extraction: description contains the parsed text of the PDF
      expect(res.body.newCourse.description).toBe(mockPdfContent);

      // Verify embedding generation: syllabusVector is populated with the mocked 768-dimensional array
      expect(res.body.newCourse.syllabusVector).toBeDefined();
      expect(res.body.newCourse.syllabusVector.length).toBe(768);
      expect(res.body.newCourse.syllabusVector[0]).toBe(0.125);

      // Clean up course Code CS-499-PDF
      await Course.deleteOne({ _id: res.body.newCourse._id });
    });

    test("Should reject Course update with duplicate Course Code", async () => {
      // Delete any leftover temporary course first
      await Course.deleteOne({ courseCode: "CS-TEMP-DUP" });
      // Create a temporary course
      const tempCourse = await Course.create({
        courseCode: "CS-TEMP-DUP",
        title: "Temporary Course",
        description: "Temporary Description",
        domains: [testDomainId],
        interestTags: [testTagId],
        lastUpdatedBy: new mongoose.Types.ObjectId()
      });

      // Try to update the main test course (testCourseId) to have code "CS-TEMP-DUP"
      const res = await request(app)
        .put(`/api/v1/admin/courses/${testCourseId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          courseCode: "CS-TEMP-DUP"
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toContain("already exists");

      // Clean up temp course
      await Course.deleteOne({ _id: tempCourse._id });
    });
  });

  // ==========================================
  // 4. SYNC INTERFACE DATA CONSISTENCY
  // ==========================================
  describe("Sync Interface Data Consistency Verification", () => {
    test("Should verify GET /api/v1/admin/tags/pool returns the newly created tag and matches format", async () => {
      const res = await request(app)
        .get("/api/v1/admin/tags/pool")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.statusCode).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);

      // Find our newly created tag
      const poolTag = res.body.find(t => t.id.toString() === testTagId.toString());
      expect(poolTag).toBeDefined();
      expect(poolTag.name).toBe("Large Language Models");
      expect(poolTag.domain).toBe("Artificial Intelligence");
      expect(poolTag.description).toBe("RAG, SBERT, Vector Search, and Prompt Engineering");
    });
  });

  // ==========================================
  // 5. CASCADE CLEANUP / GARBAGE COLLECTION
  // ==========================================
  describe("Cascading Deletions / Dangling References Checks", () => {
    test("Should delete domain, check child tags and course associations are pulled", async () => {
      // Deleting testDomainId
      const res = await request(app)
        .delete(`/api/v1/admin/domains/${testDomainId}`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.statusCode).toBe(200);

      // Verify Tag mapped to it is also cleaned up
      const deletedTag = await Tag.findById(testTagId);
      expect(deletedTag).toBeNull();

      // Verify Course references to the deleted domain and tag are pulled
      const updatedCourse = await Course.findById(testCourseId);
      expect(updatedCourse.domains).not.toContain(testDomainId);
      expect(updatedCourse.interestTags).not.toContain(testTagId);
    });
  });
});
