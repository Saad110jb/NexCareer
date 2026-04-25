const User = require("../models/User");

/**
 * Validates that emails belong to authorized university domains.
 * Allows root domains (nu.edu.pk) and subdomains (cfd.nu.edu.pk).
 * Bypass logic added for Super Admin roles.
 */
const validateUniversityEmail = async (req, res, next) => {
  try {
    const { email, role, emailList } = req.body;

    // 1. BYPASS: If the request is specifically for a SUPER_ADMIN, skip domain check
    // This allows root@gmail.com to register or log in.
    if (role === "SUPER_ADMIN" || (req.user && req.user.role === "SUPER_ADMIN")) {
      return next();
    }

    // 2. Fetch authorized domains
    const superAdmin = await User.findOne({ role: "SUPER_ADMIN" });
    if (!superAdmin) {
      return res.status(500).json({ message: "System Error: Institutional domains not configured." });
    }

    const activeDomains = superAdmin.universityManagement.authorizedUniversities
      .filter(uni => uni.isActive)
      .map(uni => uni.domain.toLowerCase());

    const isDomainValid = (targetEmail) => {
      if (!targetEmail || typeof targetEmail !== 'string') return false;
      const emailLower = targetEmail.toLowerCase().trim();
      
      return activeDomains.some(domain => {
        // Match root (@nu.edu.pk) or subdomain (.nu.edu.pk)
        return emailLower.endsWith(`@${domain}`) || emailLower.endsWith(`.${domain}`);
      });
    };

    // 3. Validation for single email
    if (email && !isDomainValid(email)) {
      return res.status(400).json({ 
        message: `Security Error: Email must belong to an authorized domain: ${activeDomains.join(", ")}` 
      });
    }

    // 4. Validation for bulk email list
    if (emailList && Array.isArray(emailList)) {
      const invalid = emailList.filter(entry => !isDomainValid(entry.email));
      if (invalid.length > 0) {
        return res.status(400).json({ 
          message: "University Domain Required for all entries.",
          invalidEntries: invalid 
        });
      }
    }

    next();
  } catch (error) {
    res.status(500).json({ message: "Security Check Failed: " + error.message });
  }
};

module.exports = { validateUniversityEmail };