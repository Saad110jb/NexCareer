const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const path = require("path");
require("dotenv").config();

// Route Imports
const userRoutes = require("./Routes/UserRoutes");
const adminRoutes = require("./Routes/AdminRoutes");
const superAdminRoutes = require("./Routes/SuperAdminRoutes");
const studentRoutes = require("./Routes/StudentRoutes"); // New Import
const counselorRoutes = require("./Routes/CounselorRoutes"); // New Import

const app = express();

// ==========================================
// 1. GLOBAL MIDDLEWARE
// ==========================================
app.use(cors()); 
app.use(express.json()); 
app.use(express.urlencoded({ extended: true })); 

/**
 * SRS Requirement: Static File Serving
 */
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// ==========================================
// 2. ROUTE DEFINITIONS
// ==========================================

// Health Check for monitoring
app.get("/health", (req, res) => res.json({ status: "UP", timestamp: new Date() }));

// Institutional Logic Routes
app.use("/api/v1/users", userRoutes);           // Auth & General Profiles
app.use("/api/v1/admin", adminRoutes);         // Departmental Management
app.use("/api/v1/superadmin", superAdminRoutes); // System Governance

// --- New Specialized Actor Routes ---
app.use("/api/v1/student", studentRoutes);     // Student Hub (Skills, Gaps, Quizzes)
app.use("/api/v1/counselor", counselorRoutes); // Counselor Hub (Mentorship, Tracking)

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

    const PORT = process.env.PORT || 5000;
    app.listen(PORT, () => {
      console.log(`🚀 NexCareer Server running on port ${PORT}`);
      console.log(`📍 Environment: ${process.env.NODE_ENV || 'development'}`);
    });
  } catch (err) {
    console.error("❌ MongoDB connection error:", err.message);
    process.exit(1);
  }
}

startServer();