const User = require("../models/User");

const validateUniversityEmail = async (req, res, next) => {
  try {
    const { email, emailList } = req.body;

    // Fetch authorized domains from the Super Admin's config
    const superAdmin = await User.findOne({ role: "SUPER_ADMIN" });
    if (!superAdmin) return res.status(500).json({ message: "System domains not configured" });

    const activeDomains = superAdmin.universityManagement.authorizedUniversities
      .filter(uni => uni.isActive)
      .map(uni => uni.domain.toLowerCase());

    const isDomainValid = (targetEmail) => {
      const domain = targetEmail.split("@")[1]?.toLowerCase();
      return activeDomains.includes(domain);
    };

    // Validation for single email
    if (email && !isDomainValid(email)) {
      return res.status(400).json({ message: "Email domain not authorized by institution." });
    }

    // Validation for CSV/Bulk list
    if (emailList && Array.isArray(emailList)) {
      const invalid = emailList.filter(entry => !isDomainValid(entry.email));
      if (invalid.length > 0) {
        return res.status(400).json({ message: "Some emails are unauthorized", invalidEntries: invalid });
      }
    }

    next();
  } catch (error) {
    res.status(500).json({ message: "Security Check Failed: " + error.message });
  }
};

// CRITICAL: Match this name exactly in your Routes
module.exports = { validateUniversityEmail };