const request = require("supertest");
const mongoose = require("mongoose");
const path = require("path");

// Resolve .env from the src folder
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const app = require("../app");
const User = require("../models/User");
const Profile = require("../models/Profile");

// Mock pdf-parse to convert incoming buffers directly to string for testing
jest.mock("pdf-parse", () => {
  return jest.fn().mockImplementation((buffer) => {
    return Promise.resolve({
      text: buffer.toString("utf-8")
    });
  });
});

describe("Transcript Processing & Hybrid Interest Extraction Tests", () => {
  jest.setTimeout(30000);

  const testEmail = "transcript.student@nu.edu.pk";
  const testPassword = "password123";
  let authToken;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGO_URI);
    }
    await User.deleteMany({ email: testEmail });
    await Profile.deleteMany({});

    // Register a student
    const regRes = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Transcript Student",
        email: testEmail,
        password: testPassword,
        role: "STUDENT"
      });
    authToken = regRes.body.token;
  });

  afterAll(async () => {
    await User.deleteMany({ email: testEmail });
    await Profile.deleteMany({});
    await mongoose.connection.close();
  });

  test("Should parse transcript and extract only CS courses with passing grades (A, B, C)", async () => {
    // We compose a mock transcript text inside a Buffer
    const mockTranscriptText = `
      SE-101 Programming Fundamentals B+
      CS-201 Object Oriented Programming A-
      CS-202 Data Structures C
      CS-301 Artificial Intelligence F
      CS-302 Analysis of Algorithms D
      CS-305 Database Systems A
      MT-101 Calculus C-
    `;

    const res = await request(app)
      .put("/api/profile")
      .set("Authorization", `Bearer ${authToken}`)
      .field("academicDetails", JSON.stringify({
        university: "FAST-NUCES",
        major: "Computer Science",
        gpa: 3.2
      }))
      .field("skills", JSON.stringify(["Git"]))
      .field("rawInputText", "I like web development.")
      .attach("transcript", Buffer.from(mockTranscriptText), "transcript.pdf");

    expect(res.statusCode).toBe(200);
    
    // Check parsedCourses:
    // - PF (Grade B+ -> passing) -> extracted
    // - OOP (Grade A- -> passing) -> extracted
    // - Data Structures (Grade C -> passing) -> extracted
    // - Database (Grade A -> passing) -> extracted
    // - AI (Grade F -> failed) -> skipped
    // - Algorithms (Grade D -> passing) -> included
    const parsedCourses = res.body.parsedCourses;
    const courseNames = parsedCourses.map(c => typeof c === 'string' ? c : c.name);
    expect(courseNames).toContain("programming fundamentals");
    expect(courseNames).toContain("object oriented programming");
    expect(courseNames).toContain("data structures");
    expect(courseNames).toContain("databases");
    expect(courseNames).not.toContain("artificial intelligence");
    // D is a passing grade, so algorithms (CS-302 D) should be included
    expect(courseNames).toContain("algorithms");

    // Check specific grade mappings (use objectContaining to allow extra fields like courseCode)
    expect(parsedCourses).toContainEqual(expect.objectContaining({ name: "programming fundamentals", grade: "B+" }));
    expect(parsedCourses).toContainEqual(expect.objectContaining({ name: "object oriented programming", grade: "A-" }));
    expect(parsedCourses).toContainEqual(expect.objectContaining({ name: "data structures", grade: "C" }));
    expect(parsedCourses).toContainEqual(expect.objectContaining({ name: "databases", grade: "A" }));

    // Check combined interests:
    // Includes: "git", "web", "development" (from bio/skills)
    // Plus: parsed courses with passing grades
    const interests = res.body.interests;
    expect(interests).toContain("git");
    expect(interests).toContain("web");
    expect(interests).toContain("development");
    expect(interests).toContain("programming fundamentals");
    expect(interests).toContain("object oriented programming");
    expect(interests).toContain("data structures");
    expect(interests).toContain("databases");
  });

  test("Should parse uploaded image transcript (PNG) and extract CS courses with passing grades", async () => {
    // Compose a mock transcript text inside a Buffer, but prepend PNG magic bytes to simulate PNG
    const textPart = `
      SE-101 Programming Fundamentals B+
      CS-201 Object Oriented Programming A-
      CS-202 Data Structures C
      CS-301 Artificial Intelligence F
      CS-305 Database Systems A
    `;
    const textBuffer = Buffer.from(textPart, "utf-8");
    const magicBytes = Buffer.from([0x89, 0x50, 0x4E, 0x47]);
    const mockImageBuffer = Buffer.concat([magicBytes, textBuffer]);

    const res = await request(app)
      .put("/api/profile")
      .set("Authorization", `Bearer ${authToken}`)
      .field("academicDetails", JSON.stringify({
        university: "FAST-NUCES",
        major: "Computer Science",
        gpa: 3.4
      }))
      .field("skills", JSON.stringify(["React"]))
      .field("rawInputText", "Interested in AI")
      .attach("transcript", mockImageBuffer, "transcript.png");

    expect(res.statusCode).toBe(200);

    const parsedCourses = res.body.parsedCourses;
    const courseNames = parsedCourses.map(c => typeof c === 'string' ? c : c.name);
    expect(courseNames).toContain("programming fundamentals");
    expect(courseNames).toContain("object oriented programming");
    expect(courseNames).toContain("data structures");
    expect(courseNames).toContain("databases");
    expect(courseNames).not.toContain("artificial intelligence");

    // Check specific grade mappings (use objectContaining to allow extra fields like courseCode)
    expect(parsedCourses).toContainEqual(expect.objectContaining({ name: "programming fundamentals", grade: "B+" }));
    expect(parsedCourses).toContainEqual(expect.objectContaining({ name: "object oriented programming", grade: "A-" }));
    expect(parsedCourses).toContainEqual(expect.objectContaining({ name: "data structures", grade: "C" }));
    expect(parsedCourses).toContainEqual(expect.objectContaining({ name: "databases", grade: "A" }));

    const interests = res.body.interests;
    expect(interests).toContain("react");
    expect(interests).toContain("programming fundamentals");
    expect(interests).toContain("databases");
  });

  test("Should retrieve profile with parsedCourses and transcriptUrl successfully", async () => {
    const res = await request(app)
      .get("/api/profile")
      .set("Authorization", `Bearer ${authToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.academicDetails.university).toBe("FAST-NUCES");
    const courseNames = res.body.parsedCourses.map(c => typeof c === 'string' ? c : c.name);
    expect(courseNames).toContain("programming fundamentals");
    expect(res.body.transcriptUrl).toContain("transcript.png"); // Should hold the last uploaded transcript.png
  });
});
