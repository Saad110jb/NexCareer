const request = require("supertest");
const mongoose = require("mongoose");
const path = require("path");

// Load .env
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const app = require("../app");
const User = require("../models/User");
const Profile = require("../models/Profile");

// Ensure Student model is loaded (as it's a discriminator)
require("../models/Student");

describe("Auth & Student Profile Integration Tests", () => {
  jest.setTimeout(30000);

  const testEmail = "test.student@nu.edu.pk";
  const testPassword = "securePassword123";
  const testName = "Test Student";

  let authToken;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGO_URI);
    }
    // Clean up test data
    await User.deleteMany({ email: testEmail });
    await Profile.deleteMany({});
  });

  afterAll(async () => {
    // Clean up test data and close connection
    await User.deleteMany({ email: testEmail });
    await Profile.deleteMany({});
    await mongoose.connection.close();
  });

  // ==========================================
  // 1. REGISTRATION ENDPOINT TESTS
  // ==========================================
  describe("Registration Endpoint (POST /api/auth/register)", () => {
    test("Should successfully register a new student with university email", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .send({
          name: testName,
          email: testEmail,
          password: testPassword,
          role: "STUDENT"
        });

      expect(res.statusCode).toBe(201);
      expect(res.body).toHaveProperty("token");
      expect(res.body.role).toBe("STUDENT");
      expect(res.body.user.email).toBe(testEmail);
      expect(res.body.user.fullName).toBe(testName);
    });

    test("Should fail to register a student with non-university email", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Fake Student",
          email: "fake.student@gmail.com",
          password: "password123",
          role: "STUDENT"
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toContain("university email");
    });

    test("Should fail to register with an already registered email", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .send({
          name: testName,
          email: testEmail,
          password: testPassword,
          role: "STUDENT"
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toContain("already exists");
    });
  });

  // ==========================================
  // 2. LOGIN ENDPOINT TESTS
  // ==========================================
  describe("Login Endpoint (POST /api/auth/login)", () => {
    test("Should authenticate student and return a JWT token", async () => {
      const res = await request(app)
        .post("/api/auth/login")
        .send({
          email: testEmail,
          password: testPassword
        });

      expect(res.statusCode).toBe(200);
      expect(res.body).toHaveProperty("token");
      expect(res.body.role).toBe("STUDENT");
      expect(res.body.user.email).toBe(testEmail);
      
      authToken = res.body.token; // Save for profile tests
    });

    test("Should fail login with incorrect password", async () => {
      const res = await request(app)
        .post("/api/auth/login")
        .send({
          email: testEmail,
          password: "wrongpassword"
        });

      expect(res.statusCode).toBe(401);
      expect(res.body.message).toBe("Invalid credentials");
    });
  });

  // ==========================================
  // 3. PROFILE ENDPOINT TESTS
  // ==========================================
  describe("Profile Endpoint (GET & PUT /api/profile)", () => {
    test("Should fail to access profile endpoints without authorization token", async () => {
      const getRes = await request(app).get("/api/profile");
      expect(getRes.statusCode).toBe(401);

      const putRes = await request(app)
        .put("/api/profile")
        .send({ rawInputText: "test" });
      expect(putRes.statusCode).toBe(401);
    });

    test("Should return default empty profile if none exists yet", async () => {
      const res = await request(app)
        .get("/api/profile")
        .set("Authorization", `Bearer ${authToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.skills).toEqual([]);
      expect(res.body.interests).toEqual([]);
      expect(res.body.rawInputText).toBe("");
    });

    test("Should successfully update profile and auto-extract NLP interests", async () => {
      const academicDetails = {
        university: "FAST-NUCES CFD",
        major: "Software Engineering",
        gpa: 3.85
      };
      const skills = ["JavaScript", "HTML", "CSS"];
      const rawInputText = "I want to learn Python, Machine Learning, Node.js and C++. I am highly interested in building neural networks.";

      const res = await request(app)
        .put("/api/profile")
        .set("Authorization", `Bearer ${authToken}`)
        .send({
          academicDetails,
          skills,
          rawInputText
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.academicDetails.university).toBe(academicDetails.university);
      expect(res.body.academicDetails.major).toBe(academicDetails.major);
      expect(res.body.academicDetails.gpa).toBe(academicDetails.gpa);
      expect(res.body.skills).toEqual(skills);
      expect(res.body.rawInputText).toBe(rawInputText);

      // Verify that interest keywords were automatically and cleanly extracted via NLP
      // Should include python, machine, learning, node.js, c++, building, neural, networks
      // Should exclude stop words or general fillers
      const interests = res.body.interests;
      expect(interests).toContain("python");
      expect(interests).toContain("machine");
      expect(interests).toContain("learning");
      expect(interests).toContain("node.js");
      expect(interests).toContain("c++");
      expect(interests).toContain("neural");
      expect(interests).toContain("networks");
      expect(interests).not.toContain("i");
      expect(interests).not.toContain("want");
      expect(interests).not.toContain("to");
      expect(interests).not.toContain("and");
      expect(interests).not.toContain("interested");
    });

    test("Should successfully fetch the updated profile", async () => {
      const res = await request(app)
        .get("/api/profile")
        .set("Authorization", `Bearer ${authToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.academicDetails.major).toBe("Software Engineering");
      expect(res.body.interests).toContain("python");
    });

    test("Should successfully fetch AI skill suggestions", async () => {
      const res = await request(app)
        .get("/api/profile/suggest-skills?query=react")
        .set("Authorization", `Bearer ${authToken}`);

      expect(res.statusCode).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body).toContain("React");
      expect(res.body).toContain("Redux");
    });
  });
});
