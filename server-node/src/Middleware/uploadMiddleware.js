const multer = require("multer");
const path = require("path");

// Configure storage for institutional documents
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (file.mimetype === "application/pdf") {
      cb(null, "uploads/syllabi/"); // For Course Syllabus [cite: 471]
    } else {
      cb(null, "uploads/csv/"); // For Bulk Whitelisting 
    }
  },
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  }
});

// File filter to ensure only PDF and CSV are accepted
const fileFilter = (req, file, cb) => {
  const allowedTypes = ["application/pdf", "text/csv", "application/vnd.ms-excel"];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Invalid file type. Only PDF and CSV are allowed."), false);
  }
};

const upload = multer({ storage, fileFilter });

module.exports = upload;