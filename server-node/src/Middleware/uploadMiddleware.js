const multer = require("multer");
const path = require("path");
const fs = require("fs");

/**
 * Ensures all required upload directories exist on server startup.
 * Prevents "no such file or directory" errors during file saving.
 */
const uploadDirs = ["uploads/syllabi", "uploads/csv", "uploads/transcripts", "uploads/avatars"];
uploadDirs.forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// Configure Storage based on File Type and Context
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const field = file.fieldname;
    const mime = file.mimetype;

    if (field === "syllabus") {
      cb(null, "uploads/syllabi/");
    } else if (field === "file" || mime === "text/csv") {
      cb(null, "uploads/csv/");
    } else if (field === "transcript") {
      cb(null, "uploads/transcripts/");
    } else if (field === "avatar") {
      cb(null, "uploads/avatars/");
    } else {
      cb(new Error("Unrecognized upload field"), null);
    }
  },
  filename: (req, file, cb) => {
    // Format: Timestamp-UserID-OriginalName
    const userId = req.user ? req.user.id : "guest";
    cb(null, `${Date.now()}-${userId}-${file.originalname}`);
  }
});

/**
 * Comprehensive File Filter
 * Restricts formats to preserve institutional security and data integrity.
 */
const fileFilter = (req, file, cb) => {
  const field = file.fieldname;
  const mime = file.mimetype;

  const allowedPdfs = ["application/pdf"];
  const allowedCsvs = ["text/csv", "application/vnd.ms-excel", "application/csv"];
  const allowedImages = ["image/jpeg", "image/png", "image/webp"];

  if (field === "syllabus" || field === "transcript") {
    allowedPdfs.includes(mime) ? cb(null, true) : cb(new Error("PDF required for academic documents."), false);
  } else if (field === "file") {
    allowedCsvs.includes(mime) ? cb(null, true) : cb(new Error("CSV format required for bulk whitelisting."), false);
  } else if (field === "avatar") {
    allowedImages.includes(mime) ? cb(null, true) : cb(new Error("Only JPG, PNG, and WEBP images allowed."), false);
  } else {
    cb(null, true);
  }
};

const upload = multer({ 
  storage, 
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB Limit for transcripts/syllabi
  }
});

module.exports = upload;