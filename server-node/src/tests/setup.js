const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

// Redirect MONGO_URI to test database in test environment to prevent data loss in development database
if (process.env.MONGO_URI) {
  process.env.MONGO_URI = process.env.MONGO_URI.replace(/\/nexcareer_db\b/, "/nexcareer_test_db");
}
