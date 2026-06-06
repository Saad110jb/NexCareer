require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const path = require("path");

const userRoutes = require("./Routes/UserRoutes");
const adminRoutes = require("./Routes/AdminRoutes");
const superAdminRoutes = require("./Routes/SuperAdminRoutes");
const authRoutes = require("./Routes/AuthRoutes");
const profileRoutes = require("./Routes/ProfileRoutes");
const assessmentRoutes = require("./Routes/AssessmentRoutes");
const externalCourseRoutes = require("./Routes/ExternalCourseRoutes");
const studentRoutes = require("./Routes/StudentRoutes");
const counselorRoutes = require("./Routes/CounselorRoutes");
const notificationRoutes = require("./Routes/NotificationRoutes");

require("dotenv").config();

// Redirect to test database in test environment to prevent data loss in development database
if (process.env.NODE_ENV === "test" && process.env.MONGO_URI) {
  if (!process.env.MONGO_URI.includes("test")) {
    process.env.MONGO_URI = process.env.MONGO_URI.replace(/\/nexcareer_db\b/, "/nexcareer_test_db");
  }
}

const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

// Custom Mongo Sanitize Middleware to avoid getter-only errors on req.query in Express/Supertest
const mongoSanitize = () => {
  const sanitizeObject = (obj) => {
    if (obj instanceof Object) {
      for (const key in obj) {
        if (key.startsWith("$") || key.includes(".")) {
          delete obj[key];
        } else {
          sanitizeObject(obj[key]);
        }
      }
    }
  };
  return (req, res, next) => {
    if (req.body) sanitizeObject(req.body);
    if (req.query) sanitizeObject(req.query);
    if (req.params) sanitizeObject(req.params);
    next();
  };
};

const app = express();

// Rate Limiters (skip in test environment to avoid breaking integration tests)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: { message: "Too many requests from this IP, please try again after 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === "test"
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { message: "Too many login attempts. Please try again after 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === "test"
});

// ==========================================
// 1. GLOBAL MIDDLEWARE
// ==========================================
app.use(helmet({
  contentSecurityPolicy: false // Disable CSP if loading scripts from CDNs in UI, or keep standard
}));
app.use(mongoSanitize());
app.use("/api", apiLimiter);

// Auth login protections
app.use("/api/auth/login", authLimiter);
app.use("/api/v1/auth/login", authLimiter);
app.use("/api/v1/superadmin/login", authLimiter);
app.use("/api/v1/users/login", authLimiter);

app.use(cors()); // Enable Cross-Origin Resource Sharing for React frontend
app.use(express.json()); // Parse incoming JSON payloads
app.use(express.urlencoded({ extended: true })); // Parse URL-encoded data

/**
 * SRS Requirement: Static File Serving
 * Allows the frontend to access uploaded syllabus PDFs.
 */
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// ==========================================
// 2. ROUTE DEFINITIONS
// ==========================================

// Health Check for monitoring
app.get("/health", (req, res) => res.json({ status: "UP", timestamp: new Date() }));

// Institutional Logic Routes
app.use("/api/v1/users", userRoutes);       // Auth & General Profiles
app.use("/api/v1/admin", adminRoutes);     // Departmental Management
app.use("/api/v1/superadmin", superAdminRoutes); // System Governance

// Auth and Profile management routes (master prompt compliance)
app.use("/api/auth", authRoutes);
app.use("/api/v1/auth", authRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/assessment", assessmentRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/v1/notifications", notificationRoutes);

// External Course Cache (UC-13 / Task 3) — public student-facing read
app.use("/api/v1/courses", externalCourseRoutes);

// Specialized Actor Routes (Student and Counselor Hubs)
app.use("/api/v1/student", studentRoutes);
app.use("/api/v1/counselor", counselorRoutes);

// ==========================================
// 3. GLOBAL ERROR HANDLING
// ==========================================
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    message: "An internal server error occurred",
    error: process.env.NODE_ENV === "development" ? err.message : {}
  });
});

// ==========================================
// 4. DATABASE & SERVER STARTUP
// ==========================================
async function startServer() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("✅ MongoDB Connected Successfully");

    // Initialise automated scraper scheduler (skip in test environment)
    if (process.env.NODE_ENV !== "test") {
      const schedulerService = require("./services/schedulerService");
      schedulerService.initScheduler();
    }

    if (process.env.NODE_ENV !== "test") {
      try {
        const User = require("./models/User");
        const Student = require("./models/Student");
        const Admin = require("./models/Admin");
        const Counsler = require("./models/Counsler");
        const SuperAdmin = require("./models/SuperAdmin");
        const bcrypt = require("bcryptjs");
        // Clean up incorrect role entries for super admins if they exist
        const existingSA1 = await User.findOne({ email: "superadmin@nu.edu.pk" });
        if (existingSA1 && existingSA1.role !== "SUPER_ADMIN") {
          console.log("⚠️ Found non-SuperAdmin with email superadmin@nu.edu.pk. Recreating as SUPER_ADMIN...");
          await User.deleteOne({ email: "superadmin@nu.edu.pk" });
        }
        const existingSA2 = await User.findOne({ email: "dev-root@nexcareer.com" });
        if (existingSA2 && existingSA2.role !== "SUPER_ADMIN") {
          console.log("⚠️ Found non-SuperAdmin with email dev-root@nexcareer.com. Recreating as SUPER_ADMIN...");
          await User.deleteOne({ email: "dev-root@nexcareer.com" });
        }

        const studentExists = await User.findOne({ email: "saad@cfd.nu.edu.pk" });
        const adminExists = await User.findOne({ email: "admin@nu.edu.pk" });
        const counselorExists = await User.findOne({ email: "advisor@nu.edu.pk" });
        const superAdminExists = await User.findOne({ email: "superadmin@nu.edu.pk" });
        const superAdmin2Exists = await User.findOne({ email: "dev-root@nexcareer.com" });
 
        if (!studentExists || !adminExists || !counselorExists || !superAdminExists || !superAdmin2Exists) {
          console.log("🌱 Checking and seeding missing default users for development...");
          const hashedPassword = await bcrypt.hash("password123", 10);
 
          if (!studentExists) {
            await Student.create({
              fullName: "Muhammad Saad",
              email: "saad@cfd.nu.edu.pk",
              passwordHash: hashedPassword,
              role: "STUDENT",
              isApproved: true,
              academicRepository: { currentSemester: 6, cgpa: 3.5 }
            });
            console.log("✅ Default Student seeded successfully!");
          }
 
          if (!adminExists) {
            await Admin.create({
              fullName: "Department Admin",
              email: "admin@nu.edu.pk",
              passwordHash: hashedPassword,
              role: "ADMIN",
              isApproved: true,
              department: "Computer Science"
            });
            console.log("✅ Default Admin seeded successfully!");
          }
 
          if (!counselorExists) {
            await Counsler.create({
              fullName: "Ayesha",
              email: "advisor@nu.edu.pk",
              passwordHash: hashedPassword,
              role: "COUNSELOR",
              isApproved: true,
              specialization: "Software Engineering"
            });
            console.log("✅ Default Counselor seeded successfully!");
          }
 
          if (!superAdminExists) {
            await SuperAdmin.create({
              fullName: "Global Controller",
              email: "superadmin@nu.edu.pk",
              passwordHash: hashedPassword,
              isApproved: true,
              role: "SUPER_ADMIN"
            });
            console.log("✅ Default Super Admin seeded successfully!");
          }

          if (!superAdmin2Exists) {
            await SuperAdmin.create({
              fullName: "Super Root Admin",
              email: "dev-root@nexcareer.com",
              passwordHash: hashedPassword,
              isApproved: true,
              role: "SUPER_ADMIN"
            });
            console.log("✅ Default Super Admin 2 (dev-root@nexcareer.com) seeded successfully!");
          }

          // Seed default feature flags if missing
          const SystemConfig = require("./models/SystemConfig");
          const configExists = await SystemConfig.findOne({ key: "default" });
          if (!configExists) {
            await SystemConfig.create({ key: "default" });
            console.log("✅ Default System Config feature flags seeded successfully!");
          }
        }
      } catch (seedErr) {
        console.error("⚠️ Failed to seed default users:", seedErr.message);
      }
    }

    const PORT = process.env.PORT || 5000;
    // Check if the server isn't already running (helps in testing)
    if (!module.parent) {
      app.listen(PORT, () => {
        console.log(`🚀 NexCareer Server running on port ${PORT}`);
      });
    }
  } catch (err) {
    console.error("❌ MongoDB connection error:", err.message);
    // Don't exit if we are in a test environment
    if (process.env.NODE_ENV !== 'test') process.exit(1);
  }
}

// ONLY start the server if this file is run directly (node app.js)
// If required by Jest, it will NOT start the server automatically
if (require.main === module) {
  startServer();
}

module.exports = app; // CRITICAL for supertest