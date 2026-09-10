const Course = require("../models/Course");
const User = require("../models/User");
const Notification = require("../models/Notification");
const csv = require("csvtojson");
const Domain = require("../models/Domain");
const Tag = require("../models/Tag");
const nlpService = require("../services/nlpService");
const pdfParseModule = require("pdf-parse");

/**
 * Robust wrapper to support both legacy/mocked function-based pdf-parse 
 * and the newer v2+ object-oriented class-based pdf-parse.
 */
async function pdfParse(fileBuffer) {
  if (typeof pdfParseModule === "function") {
    return await pdfParseModule(fileBuffer);
  }
  if (pdfParseModule && typeof pdfParseModule.PDFParse === "function") {
    const parser = new pdfParseModule.PDFParse({ data: fileBuffer });
    return await parser.getText();
  }
  throw new Error("pdf-parse module format not recognized");
}

/**
 * Controller for Departmental Admin Operations.
 * Manages institutional access, course catalogs, and syllabus indexing.
 */
const AdminController = {
  
  // ==========================================
  // 1. COURSE CATALOG MANAGEMENT (UC-10, UC-11)
  // ==========================================

  addCourse: async (req, res) => {
    try {
      const { courseCode, title, creditHours, description, tags, domains, interestTags, status } = req.body;
      
      if (!courseCode || !title || !description) {
        return res.status(400).json({ message: "Course code, title, and description are required." });
      }

      // Check duplicate courseCode
      const existingCourse = await Course.findOne({ courseCode: courseCode.trim() });
      if (existingCourse) {
        return res.status(400).json({ message: `Course with code ${courseCode} already exists.` });
      }

      // Parse domains
      let domainsArray = [];
      if (domains) {
        if (Array.isArray(domains)) {
          domainsArray = domains;
        } else if (typeof domains === 'string') {
          try {
            domainsArray = JSON.parse(domains);
            if (!Array.isArray(domainsArray)) {
              domainsArray = [domainsArray];
            }
          } catch (e) {
            domainsArray = domains.split(',').map(d => d.trim()).filter(Boolean);
          }
        }
      }

      // Parse interestTags
      let tagsArray = [];
      if (interestTags) {
        if (Array.isArray(interestTags)) {
          tagsArray = interestTags;
        } else if (typeof interestTags === 'string') {
          try {
            tagsArray = JSON.parse(interestTags);
            if (!Array.isArray(tagsArray)) {
              tagsArray = [tagsArray];
            }
          } catch (e) {
            tagsArray = interestTags.split(',').map(t => t.trim()).filter(Boolean);
          }
        }
      }

      // Validate domains exist in DB
      for (const domId of domainsArray) {
        const domExists = await Domain.findById(domId);
        if (!domExists) {
          return res.status(400).json({ message: `Domain with ID ${domId} does not exist.` });
        }
      }

      // Validate tags exist in DB
      for (const tagId of tagsArray) {
        const tagExists = await Tag.findById(tagId);
        if (!tagExists) {
          return res.status(400).json({ message: `Tag with ID ${tagId} does not exist.` });
        }
      }

      // Populate legacy tags
      let legacyTags = [];
      if (tagsArray.length > 0) {
        const populatedTags = await Tag.find({ _id: { $in: tagsArray } });
        legacyTags = populatedTags.map(t => t.name);
      } else if (tags) {
        legacyTags = Array.isArray(tags) 
          ? tags 
          : typeof tags === 'string' 
            ? tags.split(',').map(t => t.trim()).filter(Boolean)
            : [];
      }

      // RAG Vector Embedding generation (UC-11)
      let syllabusVector = [];
      let parsedText = description;
      if (req.file) {
        try {
          const fs = require("fs");
          const fileBuffer = fs.readFileSync(req.file.path);
          const pdfData = await pdfParse(fileBuffer);
          if (pdfData && pdfData.text) {
            parsedText = pdfData.text;
          }
        } catch (err) {
          console.error("PDF parsing error:", err.message);
        }
      }

      if (parsedText && process.env.GEMINI_API_KEY) {
        try {
          const embeddingResult = await nlpService.generateEmbedding(parsedText);
          if (embeddingResult) {
            syllabusVector = embeddingResult;
          }
        } catch (err) {
          console.error("RAG embedding generation failed:", err.message);
        }
      }

      const newCourse = new Course({
        courseCode: courseCode.trim(),
        title: title.trim(),
        creditHours,
        description: parsedText || description,
        tags: legacyTags,
        domains: domainsArray,
        interestTags: tagsArray,
        syllabusVector,
        status: status || "Offered",
        lastUpdatedBy: req.user.id
      });

      await newCourse.save();
      
      // Update Admin metrics
      await User.findByIdAndUpdate(req.user.id, {
        $inc: { "managedResources.totalCoursesManaged": 1 }
      });

      // Feature 3.1: Broadcast to all students
      const students = await User.find({ role: "STUDENT" }).select("_id");
      const alerts = students.map(student => ({
        recipient: student._id,
        type: "SYSTEM_UPDATE",
        message: `New elective added: ${courseCode} - ${title}.`,
        metadata: { courseId: newCourse._id }
      }));
      
      if (alerts.length > 0) await Notification.insertMany(alerts);

      res.status(201).json({ message: "Course added successfully", newCourse });
    } catch (error) {
      res.status(500).json({ message: "Error adding course: " + error.message });
    }
  },

  updateCourse: async (req, res) => {
    try {
      const { courseId } = req.params;
      const updates = req.body;
      updates.lastUpdatedBy = req.user.id;

      if (updates.courseCode) {
        const duplicate = await Course.findOne({ 
          courseCode: updates.courseCode.trim(), 
          _id: { $ne: courseId } 
        });
        if (duplicate) {
          return res.status(400).json({ message: `Course with code ${updates.courseCode} already exists.` });
        }
        updates.courseCode = updates.courseCode.trim();
      }

      // Parse and validate domains
      if (updates.domains) {
        let parsedDomains = [];
        if (Array.isArray(updates.domains)) {
          parsedDomains = updates.domains;
        } else if (typeof updates.domains === 'string') {
          try {
            parsedDomains = JSON.parse(updates.domains);
            if (!Array.isArray(parsedDomains)) {
              parsedDomains = [parsedDomains];
            }
          } catch (e) {
            parsedDomains = updates.domains.split(',').map(d => d.trim()).filter(Boolean);
          }
        }
        updates.domains = parsedDomains;

        for (const domId of updates.domains) {
          const domExists = await Domain.findById(domId);
          if (!domExists) {
            return res.status(400).json({ message: `Domain with ID ${domId} does not exist.` });
          }
        }
      }

      // Parse and validate interestTags
      if (updates.interestTags) {
        let parsedTags = [];
        if (Array.isArray(updates.interestTags)) {
          parsedTags = updates.interestTags;
        } else if (typeof updates.interestTags === 'string') {
          try {
            parsedTags = JSON.parse(updates.interestTags);
            if (!Array.isArray(parsedTags)) {
              parsedTags = [parsedTags];
            }
          } catch (e) {
            parsedTags = updates.interestTags.split(',').map(t => t.trim()).filter(Boolean);
          }
        }
        updates.interestTags = parsedTags;

        for (const tagId of updates.interestTags) {
          const tagExists = await Tag.findById(tagId);
          if (!tagExists) {
            return res.status(400).json({ message: `Tag with ID ${tagId} does not exist.` });
          }
        }

        // Populate legacy tags
        if (updates.interestTags.length > 0) {
          const populatedTags = await Tag.find({ _id: { $in: updates.interestTags } });
          updates.tags = populatedTags.map(t => t.name);
        } else {
          updates.tags = [];
        }
      }

      // req.file path is generated by uploadMiddleware.js if files are uploaded during PUT
      if (req.file) {
        try {
          const fs = require("fs");
          const fileBuffer = fs.readFileSync(req.file.path);
          const pdfData = await pdfParse(fileBuffer);
          if (pdfData && pdfData.text) {
            updates.description = pdfData.text;
          }
        } catch (err) {
          console.error("PDF parsing error:", err.message);
        }
      }

      // Update RAG Vector Embedding if syllabus text / description changed
      if (updates.description && process.env.GEMINI_API_KEY) {
        try {
          const embeddingResult = await nlpService.generateEmbedding(updates.description);
          if (embeddingResult) {
            updates.syllabusVector = embeddingResult;
          }
        } catch (err) {
          console.error("RAG embedding generation failed:", err.message);
        }
      }

      const updatedCourse = await Course.findByIdAndUpdate(courseId, updates, { new: true });
      if (!updatedCourse) return res.status(404).json({ message: "Course not found" });

      // Notify if status changes to alert students about seat availability
      if (updates.status === "Seats Full" || updates.status === "Not Offered") {
        await Notification.create({
          recipient: req.user.id,
          type: "SYSTEM_UPDATE",
          message: `Status updated for ${updatedCourse.courseCode} to ${updates.status}.`
        });
      }

      res.status(200).json({ message: "Course updated successfully", updatedCourse });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  deleteCourse: async (req, res) => {
    try {
      const { courseId } = req.params;
      const course = await Course.findByIdAndDelete(courseId);
      if (!course) return res.status(404).json({ message: "Course not found" });

      await User.findByIdAndUpdate(req.user.id, {
        $inc: { "managedResources.totalCoursesManaged": -1 }
      });

      res.status(200).json({ message: "Course removed from catalog" });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  // ==========================================
  // 2. INSTITUTIONAL ACCESS (UC-17)
  // ==========================================

 bulkWhitelist: async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: "CSV file required" });

    // 1. Fetch authorized domains (matching your middleware logic)
    const superAdmin = await User.findOne({ role: "SUPER_ADMIN" });
    if (!superAdmin) {
      return res.status(500).json({ message: "System Error: Institutional domains not configured." });
    }

    const activeDomains = superAdmin.universityManagement.authorizedUniversities
      .filter(uni => uni.isActive)
      .map(uni => uni.domain.toLowerCase());

    const jsonArray = await csv().fromFile(req.file.path);
    
    // 2. Map and Filter entries
    const newEntries = jsonArray.map(row => ({
      fullName: row.name || "Pending Onboarding",
      email: row.email.toLowerCase().trim(),
      role: row.role || "STUDENT",
      isApproved: true,
      passwordHash: "TEMPORARY_STUB" 
    })).filter(entry => {
      // Logic: Allow if it ends with @domain OR .domain (supports @nu.edu.pk and @cfd.nu.edu.pk)
      return activeDomains.some(domain => 
        entry.email.endsWith(`@${domain}`) || entry.email.endsWith(`.${domain}`)
      );
    });

    // 3. Bulk Insert (ordered: false allows valid ones to pass even if some fail)
    if (newEntries.length > 0) {
      await User.insertMany(newEntries, { ordered: false });
    }

    res.status(200).json({ 
      message: `Successfully processed ${newEntries.length} accounts.`,
      rejected: jsonArray.length - newEntries.length
    });
  } catch (error) {
    res.status(500).json({ message: "Bulk Creation Failed: " + error.message });
  }
},
  removeAuthorizedUser: async (req, res) => {
    try {
      const { userId } = req.params;
      const user = await User.findById(userId);
      if (!user) return res.status(404).json({ message: "User not found" });

      await User.findByIdAndUpdate(req.user.id, {
        $pull: { "universityAccess.managedWhitelist": { email: user.email } }
      });

      await User.findByIdAndDelete(userId);
      res.status(200).json({ message: "Access revoked successfully" });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  // ==========================================
  // 3. ANALYTICS & STATS (3.2.14)
  // ==========================================

  getDepartmentStats: async (req, res) => {
    try {
      const admin = await User.findById(req.user.id);
      const totalCourses = await Course.countDocuments({ department: admin.department });
      const studentsInDept = await User.countDocuments({ 
        role: "STUDENT", 
        major: admin.department 
      });

      res.status(200).json({
        department: admin.department,
        stats: { totalCourses, studentsInDept }
      });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },

  getCourses: async (req, res) => {
    try {
      const courses = await Course.find()
        .populate("domains")
        .populate("interestTags")
        .sort({ courseCode: 1 });
      res.status(200).json(courses);
    } catch (error) {
      res.status(500).json({ message: "Error fetching courses: " + error.message });
    }
  },

  getDomains: async (req, res) => {
    try {
      const domains = await Domain.find().sort({ name: 1 });
      res.status(200).json(domains);
    } catch (error) {
      res.status(500).json({ message: "Error fetching domains: " + error.message });
    }
  },

  addDomain: async (req, res) => {
    try {
      const { name, description } = req.body;
      if (!name || !name.trim()) {
        return res.status(400).json({ message: "Domain name is required." });
      }

      const existing = await Domain.findOne({ name: name.trim() });
      if (existing) {
        return res.status(400).json({ message: "Domain name already exists." });
      }

      const newDomain = new Domain({
        name: name.trim(),
        description
      });
      await newDomain.save();
      res.status(201).json({ message: "Domain added successfully", domain: newDomain });
    } catch (error) {
      res.status(500).json({ message: "Error adding domain: " + error.message });
    }
  },

  updateDomain: async (req, res) => {
    try {
      const { domainId } = req.params;
      const { name, description } = req.body;

      const domain = await Domain.findById(domainId);
      if (!domain) {
        return res.status(404).json({ message: "Domain not found." });
      }

      if (name) {
        const existing = await Domain.findOne({ name: name.trim(), _id: { $ne: domainId } });
        if (existing) {
          return res.status(400).json({ message: "Domain name already exists." });
        }
        domain.name = name.trim();
      }

      if (description !== undefined) {
        domain.description = description;
      }

      await domain.save();
      res.status(200).json({ message: "Domain updated successfully", domain });
    } catch (error) {
      res.status(500).json({ message: "Error updating domain: " + error.message });
    }
  },

  deleteDomain: async (req, res) => {
    try {
      const { domainId } = req.params;
      const domain = await Domain.findById(domainId);
      if (!domain) {
        return res.status(404).json({ message: "Domain not found." });
      }

      // Cleanup dependencies: pull domainId from all Course documents
      await Course.updateMany(
        { domains: domainId },
        { $pull: { domains: domainId } }
      );

      // Delete child tags mapped to this domain
      const childTags = await Tag.find({ domain: domainId });
      const tagIds = childTags.map(t => t._id);
      
      // Pull those tagIds from Course documents too
      if (tagIds.length > 0) {
        await Course.updateMany(
          { interestTags: { $in: tagIds } },
          { $pull: { interestTags: { $in: tagIds } } }
        );
        await Tag.deleteMany({ _id: { $in: tagIds } });
      }

      await Domain.findByIdAndDelete(domainId);

      res.status(200).json({ message: "Domain and its mapped tags deleted successfully" });
    } catch (error) {
      res.status(500).json({ message: "Error deleting domain: " + error.message });
    }
  },

  getTags: async (req, res) => {
    try {
      const tags = await Tag.find().populate("domain").sort({ name: 1 });
      res.status(200).json(tags);
    } catch (error) {
      res.status(500).json({ message: "Error fetching tags: " + error.message });
    }
  },

  addTag: async (req, res) => {
    try {
      const { name, domain, description } = req.body;
      if (!name || !name.trim()) {
        return res.status(400).json({ message: "Tag name is required." });
      }
      if (!domain) {
        return res.status(400).json({ message: "Mapped domain ID is required." });
      }

      const domainExists = await Domain.findById(domain);
      if (!domainExists) {
        return res.status(400).json({ message: "Mapped domain does not exist." });
      }

      const existing = await Tag.findOne({ name: name.trim() });
      if (existing) {
        return res.status(400).json({ message: "Tag name already exists." });
      }

      const newTag = new Tag({
        name: name.trim(),
        domain,
        description
      });
      await newTag.save();
      res.status(201).json({ message: "Tag added successfully", tag: newTag });
    } catch (error) {
      res.status(500).json({ message: "Error adding tag: " + error.message });
    }
  },

  updateTag: async (req, res) => {
    try {
      const { tagId } = req.params;
      const { name, domain, description } = req.body;

      const tag = await Tag.findById(tagId);
      if (!tag) {
        return res.status(404).json({ message: "Tag not found." });
      }

      if (name) {
        const existing = await Tag.findOne({ name: name.trim(), _id: { $ne: tagId } });
        if (existing) {
          return res.status(400).json({ message: "Tag name already exists." });
        }
        tag.name = name.trim();
      }

      if (domain) {
        const domainExists = await Domain.findById(domain);
        if (!domainExists) {
          return res.status(400).json({ message: "Mapped domain does not exist." });
        }
        tag.domain = domain;
      }

      if (description !== undefined) {
        tag.description = description;
      }

      await tag.save();
      res.status(200).json({ message: "Tag updated successfully", tag });
    } catch (error) {
      res.status(500).json({ message: "Error updating tag: " + error.message });
    }
  },

  deleteTag: async (req, res) => {
    try {
      const { tagId } = req.params;
      const tag = await Tag.findById(tagId);
      if (!tag) {
        return res.status(404).json({ message: "Tag not found." });
      }

      // Cleanup dependencies: pull tagId from Course documents
      await Course.updateMany(
        { interestTags: tagId },
        { $pull: { interestTags: tagId } }
      );

      await Tag.findByIdAndDelete(tagId);
      res.status(200).json({ message: "Tag deleted successfully" });
    } catch (error) {
      res.status(500).json({ message: "Error deleting tag: " + error.message });
    }
  },

  getTagPool: async (req, res) => {
    try {
      const tags = await Tag.find().populate("domain");
      const pool = tags.map(t => ({
        id: t._id,
        name: t.name,
        domain: t.domain ? t.domain.name : "Unassigned",
        description: t.description || ""
      }));
      res.status(200).json(pool);
    } catch (error) {
      res.status(500).json({ message: "Error fetching tag pool: " + error.message });
    }
  },

  getActiveUsers: async (req, res) => {
    try {
      const users = await User.find({ isApproved: { $ne: false }, role: { $ne: "SUPER_ADMIN" } }).sort({ fullName: 1 });
      res.status(200).json(users);
    } catch (error) {
      res.status(500).json({ message: "Error fetching active users: " + error.message });
    }
  },

  getPendingUsers: async (req, res) => {
    try {
      const users = await User.find({ isApproved: false, role: { $in: ["STUDENT", "COUNSELOR"] } }).sort({ createdAt: -1 });
      res.status(200).json(users);
    } catch (error) {
      res.status(500).json({ message: "Error fetching pending users: " + error.message });
    }
  },

  createProvisionedUser: async (req, res) => {
    try {
      const { name, email, role } = req.body;

      if (!name || !email || !role) {
        return res.status(400).json({ message: "Name, email, and role are required." });
      }

      const emailLower = email.toLowerCase().trim();

      // Strict Subdomain Validation
      const domainRegex = /^[a-zA-Z0-9._%+-]+@([a-zA-Z0-9-]+\.)*nu\.edu\.pk$/i;
      if (!domainRegex.test(emailLower)) {
        return res.status(400).json({ message: "University Domain Required" });
      }

      const targetRole = role.toUpperCase().trim();

      // Hierarchical Provisioning Rules
      if (targetRole === "ADMIN") {
        // Standard Admin (non-head) cannot create any Admin role
        if (req.user.role === "ADMIN" && !req.user.isHeadAdmin) {
          return res.status(403).json({ message: "Access Denied: Only the Super Admin can establish Head Administrative privileges." });
        }
        // Head Admin cannot create another Head Admin
        if (req.body.isHeadAdmin === true && req.user.role !== "SUPER_ADMIN") {
          return res.status(403).json({ message: "Access Denied: Only the Super Admin can establish Head Administrative privileges." });
        }
      } else if (targetRole === "SUPER_ADMIN") {
        if (req.user.role !== "SUPER_ADMIN") {
          return res.status(403).json({ message: "Access Denied: Only the Super Admin can establish Head Administrative privileges." });
        }
      }

      // The Superadmin Firewall: Standard/Head Admins cannot set isHeadAdmin: true
      if (req.body.isHeadAdmin === true && req.user.role !== "SUPER_ADMIN") {
        return res.status(403).json({ message: "Access Denied: Only the Super Admin can establish Head Administrative privileges." });
      }

      // Uniqueness Check
      const userExists = await User.findOne({ email: emailLower });
      if (userExists) {
        return res.status(400).json({ message: "User already exists with this email." });
      }

      const bcrypt = require("bcryptjs");
      const Student = require("../models/Student");
      const Counsler = require("../models/Counsler");
      const Admin = require("../models/Admin");

      let tempPassword;
      if (targetRole === "STUDENT" || targetRole === "COUNSELOR") {
        const cleanName = name.trim().toLowerCase().replace(/\s+/g, "").replace(/[^a-z0-9]/g, "");
        tempPassword = `${cleanName || "user"}${Math.floor(1000 + Math.random() * 9000)}`;
      } else {
        tempPassword = "Welcome" + Math.floor(1000 + Math.random() * 9000) + "!";
      }
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(tempPassword, salt);

      let newUser;
      if (targetRole === "STUDENT") {
        newUser = new Student({
          fullName: name.trim(),
          email: emailLower,
          passwordHash: hashedPassword,
          role: "STUDENT",
          isApproved: true,
          tempPassword: tempPassword
        });
      } else if (targetRole === "COUNSELOR") {
        newUser = new Counsler({
          fullName: name.trim(),
          email: emailLower,
          passwordHash: hashedPassword,
          role: "COUNSELOR",
          isApproved: true,
          tempPassword: tempPassword
        });
      } else if (targetRole === "ADMIN") {
        newUser = new Admin({
          fullName: name.trim(),
          email: emailLower,
          passwordHash: hashedPassword,
          role: "ADMIN",
          isApproved: true,
          isHeadAdmin: req.body.isHeadAdmin === true,
          department: "Computer Science",
          tempPassword: tempPassword
        });
      } else {
        newUser = new User({
          fullName: name.trim(),
          email: emailLower,
          passwordHash: hashedPassword,
          role: targetRole,
          isApproved: true,
          isHeadAdmin: req.body.isHeadAdmin === true,
          tempPassword: tempPassword
        });
      }

      await newUser.save({ validateBeforeSave: false });

      // Welcome dispatch welcome credentials log
      console.log(`[Email Stub] Welcome email sent to ${emailLower} with temporary password: ${tempPassword}`);

      const { logEvent } = require("../services/auditLogService");
      if (targetRole === "COUNSELOR") {
        await logEvent(req.user.id, req.user.role, "Created counselor account");
      } else if (targetRole === "STUDENT") {
        await logEvent(req.user.id, req.user.role, "Created student account");
      } else {
        await logEvent(req.user.id, req.user.role, `Created ${targetRole.toLowerCase()} account`);
      }

      res.status(201).json({
        message: "User created successfully",
        user: {
          id: newUser._id,
          fullName: newUser.fullName,
          email: newUser.email,
          role: newUser.role,
          isApproved: newUser.isApproved,
          isHeadAdmin: newUser.isHeadAdmin
        }
      });
    } catch (error) {
      console.error("Create provisioned user error:", error);
      res.status(500).json({ message: "Failed to create user: " + error.message });
    }
  },

  bulkImportUsers: async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "CSV file required" });
      }

      const jsonArray = await csv().fromFile(req.file.path);
      
      const domainRegex = /^[a-zA-Z0-9._%+-]+@([a-zA-Z0-9-]+\.)*nu\.edu\.pk$/i;
      const bcrypt = require("bcryptjs");
      const Student = require("../models/Student");
      const Counsler = require("../models/Counsler");
      const Admin = require("../models/Admin");

      // 1. Validation phase
      const validRows = [];
      let skippedCount = 0;

      for (const row of jsonArray) {
        const name = row.name || row.Name || row.fullName || row.FullName;
        const email = row.email || row.Email;
        const role = row.role || row.Role || req.body.role;

        if (!name || !email || !role) {
          return res.status(400).json({ message: "Name, email, and role are required for all CSV rows." });
        }

        const emailLower = email.toLowerCase().trim();
        if (!domainRegex.test(emailLower)) {
          return res.status(400).json({ message: "University Domain Required" });
        }

        const roleUpper = role.toUpperCase().trim();
        // Standard Admin cannot create any Admin
        if (roleUpper === "ADMIN") {
          if (req.user.role === "ADMIN" && !req.user.isHeadAdmin) {
            return res.status(403).json({ message: "Forbidden: Standard Admin cannot provision Admins." });
          }
        }

        // Only Superadmin can create Head Admin
        if (row.isHeadAdmin === true || row.isHeadAdmin === "true") {
          if (req.user.role !== "SUPER_ADMIN") {
            return res.status(403).json({ message: "Forbidden: Only Superadmin can create Head Admins." });
          }
        }

        // Uniqueness check: skip if exists instead of throwing
        const userExists = await User.findOne({ email: emailLower });
        if (userExists) {
          skippedCount++;
          continue;
        }

        validRows.push({
          row,
          name: name.trim(),
          emailLower,
          roleUpper,
          isHeadAdminVal: row.isHeadAdmin === true || row.isHeadAdmin === "true"
        });
      }

      // 2. Creation phase
      const importedUsers = [];
      for (const validData of validRows) {
        const { row, name, emailLower, roleUpper, isHeadAdminVal } = validData;

        let tempPassword;
        if (roleUpper === "STUDENT" || roleUpper === "COUNSELOR") {
          const cleanName = name.toLowerCase().replace(/\s+/g, "").replace(/[^a-z0-9]/g, "");
          tempPassword = `${cleanName || "user"}${Math.floor(1000 + Math.random() * 9000)}`;
        } else {
          tempPassword = "Welcome" + Math.floor(1000 + Math.random() * 9000) + "!";
        }
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(tempPassword, salt);

        let newUser;
        if (roleUpper === "STUDENT") {
          newUser = new Student({
            fullName: name,
            email: emailLower,
            passwordHash: hashedPassword,
            role: "STUDENT",
            isApproved: true,
            tempPassword: tempPassword
          });
        } else if (roleUpper === "COUNSELOR") {
          newUser = new Counsler({
            fullName: name,
            email: emailLower,
            passwordHash: hashedPassword,
            role: "COUNSELOR",
            isApproved: true,
            tempPassword: tempPassword
          });
        } else if (roleUpper === "ADMIN") {
          newUser = new Admin({
            fullName: name,
            email: emailLower,
            passwordHash: hashedPassword,
            role: "ADMIN",
            isApproved: true,
            isHeadAdmin: isHeadAdminVal,
            department: "Computer Science",
            tempPassword: tempPassword
          });
        } else {
          newUser = new User({
            fullName: name,
            email: emailLower,
            passwordHash: hashedPassword,
            role: roleUpper,
            isApproved: true,
            isHeadAdmin: isHeadAdminVal,
            tempPassword: tempPassword
          });
        }

        await newUser.save({ validateBeforeSave: false });
        importedUsers.push(newUser);

        // Stub automated welcome email dispatch log
        console.log(`[Email Stub] Welcome email sent to ${emailLower} with temporary password: ${tempPassword}`);
      }

      res.status(201).json({
        message: `Import complete. ${importedUsers.length} users imported, ${skippedCount} skipped (already exist).`,
        users: importedUsers.map(u => ({ id: u._id, fullName: u.fullName, email: u.email, role: u.role }))
      });
    } catch (error) {
      console.error("Bulk import error:", error);
      res.status(500).json({ message: "Bulk import failed: " + error.message });
    }
  },

  approveUser: async (req, res) => {
    try {
      const { id } = req.params;
      const user = await User.findById(id);
      if (!user) {
        return res.status(404).json({ message: "User not found." });
      }

      // Admin can only approve Student or Counselor
      if (user.role === "SUPER_ADMIN" || user.role === "ADMIN") {
        return res.status(403).json({ message: "Forbidden: You are only authorized to approve Students and Counselors." });
      }

      user.isApproved = true;
      await user.save({ validateBeforeSave: false });

      // Dispatch activation notification
      try {
        const Notification = require("../models/Notification");
        await Notification.create({
          recipient: user._id,
          type: "SYSTEM_UPDATE",
          message: "Your account registration has been approved. Welcome to NexCareer!",
          priority: "HIGH"
        });
      } catch (err) {
        console.error("Failed to send approval notification:", err);
      }

      // Stub activation notification email
      console.log(`[Email Stub] Account activation notification sent to ${user.email}`);

      res.status(200).json({ message: "User approved successfully", user });
    } catch (error) {
      res.status(500).json({ message: "Error approving user: " + error.message });
    }
  },

  rejectUser: async (req, res) => {
    try {
      const { id } = req.params;
      const user = await User.findByIdAndDelete(id);
      if (!user) {
        return res.status(404).json({ message: "User not found." });
      }
      console.log(`[Log] Pending user request rejected for ${user.email}`);
      res.status(200).json({ message: "User request rejected and removed" });
    } catch (error) {
      res.status(500).json({ message: "Error rejecting user: " + error.message });
    }
  },

  deleteUser: async (req, res) => {
    try {
      const { id } = req.params;
      const targetUser = await User.findById(id);
      if (!targetUser) {
        return res.status(404).json({ message: "User not found." });
      }

      // Prevent self-deletion lockout
      if (req.user.id.toString() === targetUser._id.toString()) {
        return res.status(403).json({ message: "Lockout Prevention: Self-deletion is forbidden." });
      }

      // Hierarchical Deletion Rules
      if (req.user.role === "ADMIN") {
        if (req.user.isHeadAdmin) {
          // Head Admin can delete Standard Admins, students, counselors
          if (targetUser.role === "SUPER_ADMIN" || (targetUser.role === "ADMIN" && targetUser.isHeadAdmin)) {
            return res.status(403).json({ message: "Forbidden: Head Admin cannot delete other Head Admins or Superadmins." });
          }
        } else {
          // Standard Admin can delete only students and counselors
          if (targetUser.role !== "STUDENT" && targetUser.role !== "COUNSELOR") {
            return res.status(403).json({ message: "Forbidden: Standard Admin can only delete students and counselors." });
          }
        }
      } else if (req.user.role !== "SUPER_ADMIN") {
        return res.status(403).json({ message: "Forbidden: Unauthorized to delete users." });
      }

      await User.findByIdAndDelete(id);
      console.log(`[Log] User ${targetUser.email} deleted by ${req.user.role} (ID: ${req.user.id})`);
      res.status(200).json({ message: "User deleted successfully" });
    } catch (error) {
      res.status(500).json({ message: "Error deleting user: " + error.message });
    }
  },

  createHeadAdmin: async (req, res) => {
    try {
      const { name, email, password } = req.body;

      if (!name || !email) {
        return res.status(400).json({ message: "Name and email are required." });
      }

      const emailLower = email.toLowerCase().trim();
      const domainRegex = /^[a-zA-Z0-9._%+-]+@([a-zA-Z0-9-]+\.)*nu\.edu\.pk$/i;
      if (!domainRegex.test(emailLower)) {
        return res.status(400).json({ message: "University Domain Required" });
      }

      const userExists = await User.findOne({ email: emailLower });
      if (userExists) {
        return res.status(400).json({ message: "User already exists with this email." });
      }

      const bcrypt = require("bcryptjs");
      const Admin = require("../models/Admin");

      // If a password is provided by the caller (e.g. from the Super Admin UI form),
      // use it directly; otherwise fall back to a generated temp password.
      const resolvedPassword = (password && password.trim())
        ? password.trim()
        : "Welcome" + Math.floor(1000 + Math.random() * 9000) + "!";
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(resolvedPassword, salt);

      const newHeadAdmin = new Admin({
        fullName: name.trim(),
        email: emailLower,
        passwordHash: hashedPassword,
        role: "ADMIN",
        isApproved: true,
        isHeadAdmin: true,
        department: "Computer Science",
        tempPassword: resolvedPassword
      });

      await newHeadAdmin.save({ validateBeforeSave: false });

      // Welcome dispatch stub
      console.log(`[Email Stub] Welcome email sent to Head Admin ${emailLower} with temporary password: ${resolvedPassword}`);

      res.status(201).json({
        message: "Head Admin provisioned successfully",
        user: {
          id: newHeadAdmin._id,
          fullName: newHeadAdmin.fullName,
          email: newHeadAdmin.email,
          role: newHeadAdmin.role,
          isHeadAdmin: newHeadAdmin.isHeadAdmin,
          isApproved: newHeadAdmin.isApproved,
          tempPassword: resolvedPassword
        }
      });
    } catch (error) {
      console.error("Create Head Admin error:", error);
      res.status(500).json({ message: "Failed to create Head Admin: " + error.message });
    }
  },

  updateUser: async (req, res) => {
    try {
      const { id } = req.params;
      const { fullName, email, role, isHeadAdmin } = req.body;

      const user = await User.findById(id);
      if (!user) {
        return res.status(404).json({ message: "User not found." });
      }

      // Block anyone but Superadmin from editing a Superadmin profile
      if (user.role === "SUPER_ADMIN" && req.user.role !== "SUPER_ADMIN") {
        return res.status(403).json({ message: "Forbidden: Only Superadmin can modify Superadmin profiles." });
      }

      // Standard Admin cannot modify Administrative Profiles
      if (req.user.role === "ADMIN" && !req.user.isHeadAdmin) {
        if (user.role === "ADMIN" || user.role === "SUPER_ADMIN") {
          return res.status(403).json({ message: "Forbidden: Standard Admin cannot modify administrative profiles." });
        }
      }

      // Head Admin cannot modify other Head Admins
      if (req.user.role === "ADMIN" && req.user.isHeadAdmin) {
        if (user.role === "ADMIN" && user.isHeadAdmin && user._id.toString() !== req.user.id.toString()) {
          return res.status(403).json({ message: "Forbidden: Head Admin cannot modify other Head Admins." });
        }
      }

      // The Superadmin Firewall: cannot set or modify isHeadAdmin status unless Superadmin
      if (isHeadAdmin !== undefined && isHeadAdmin !== user.isHeadAdmin) {
        if (req.user.role !== "SUPER_ADMIN") {
          return res.status(403).json({ message: "Forbidden: Only Superadmin can modify Head Admin status." });
        }
        user.isHeadAdmin = isHeadAdmin;
      }

      if (email) {
        const emailLower = email.toLowerCase().trim();
        const domainRegex = /^[a-zA-Z0-9._%+-]+@([a-zA-Z0-9-]+\.)*nu\.edu\.pk$/i;
        if (!domainRegex.test(emailLower)) {
          return res.status(400).json({ message: "University Domain Required" });
        }

        const duplicate = await User.findOne({ email: emailLower, _id: { $ne: id } });
        if (duplicate) {
          return res.status(400).json({ message: "Email already in use." });
        }
        user.email = emailLower;
      }

      if (fullName) {
        user.fullName = fullName.trim();
      }

      if (role) {
        const targetRole = role.toUpperCase().trim();
        // Superadmin Firewall: Standard/Head Admins cannot promote/demote to Head status or Admin roles in a way that bypasses security
        if (targetRole === "ADMIN" && req.user.role !== "SUPER_ADMIN" && isHeadAdmin === true) {
          return res.status(403).json({ message: "Forbidden: Only Superadmin can promote users to Head Admin." });
        }
        user.role = targetRole;
      }

      await user.save({ validateBeforeSave: false });
      res.status(200).json({ message: "User updated successfully", user });
    } catch (error) {
      res.status(500).json({ message: "Error updating user: " + error.message });
    }
  },

  // ==========================================
  // 5. ENROLLMENT & CAPACITY SYSTEM
  // ==========================================

  requestEnrollment: async (req, res) => {
    try {
      const { courseId } = req.body;
      const studentId = req.user.id;
      const studentName = req.user.fullName || req.user.name || "Student";
      const studentEmail = req.user.email || "";

      if (!courseId) {
        return res.status(400).json({ message: "Course ID is required for enrollment." });
      }

      const course = await Course.findById(courseId);
      if (!course) {
        return res.status(404).json({ message: "Course not found." });
      }

      // Feature 2: CGPA & Prerequisite Gating Check
      const studentUser = await User.findById(studentId);
      const studentCgpa = studentUser?.cgpa ?? 3.2;
      const isExempt = studentUser?.isCgpaExempt === true || req.body.hasDeanExemption === true;

      if (!isExempt && course.minCgpa && studentCgpa < course.minCgpa) {
        return res.status(400).json({
          message: `Prerequisite/CGPA Gating Error: Minimum CGPA of ${course.minCgpa} required for ${course.courseCode} (Your CGPA: ${studentCgpa}). Contact Head Admin for a Dean Exemption.`
        });
      }

      // Enforce max 2 electives per student allotment limit
      const studentCourses = await Course.find({
        "enrolledStudents.studentId": studentId
      });

      if (studentCourses.length >= 2) {
        return res.status(400).json({
          message: "Allotment Limit Reached: Students are allowed a maximum of 2 elective course enrollments per semester."
        });
      }

      // Check if student already enrolled in this specific course
      const alreadyEnrolled = course.enrolledStudents.some(
        (s) => s.studentId && s.studentId.toString() === studentId.toString()
      );
      if (alreadyEnrolled) {
        return res.status(400).json({ message: "You are already enrolled in this elective." });
      }

      // Check max capacity limit (default 50)
      const limit = course.maxCapacity || 50;
      if (course.enrolledCount >= limit || course.status === "Seats Full") {
        course.status = "Seats Full";
        
        // Auto-add to Waitlist if full
        const alreadyWaitlisted = course.waitlistStudents.some(
          (s) => s.studentId && s.studentId.toString() === studentId.toString()
        );
        if (!alreadyWaitlisted) {
          course.waitlistStudents.push({ studentId, studentName, studentEmail, requestedAt: new Date() });
          await course.save();
        }

        return res.status(400).json({ 
          message: `Course Full (${limit}/50 seats). You have been automatically added to the Waitlist!`,
          status: "Seats Full",
          waitlisted: true
        });
      }

      // Record student enrollment
      course.enrolledStudents.push({
        studentId,
        studentName,
        studentEmail,
        enrolledAt: new Date()
      });
      course.enrolledCount = course.enrolledStudents.length;

      // Remove from waitlist if enrolled
      course.waitlistStudents = course.waitlistStudents.filter(
        (s) => s.studentId && s.studentId.toString() !== studentId.toString()
      );

      // Automatically change status to "Seats Full" if limit reached
      if (course.enrolledCount >= limit) {
        course.status = "Seats Full";
      }

      await course.save();

      // Broadcast notification to admin
      const admins = await User.find({ role: "ADMIN" }).select("_id");
      const alerts = admins.map(admin => ({
        recipient: admin._id,
        type: "SYSTEM_UPDATE",
        message: `Student ${studentName} enrolled in ${course.courseCode} (${course.enrolledCount}/${limit} seats filled).`,
        metadata: { courseId: course._id, studentId }
      }));
      if (alerts.length > 0) await Notification.insertMany(alerts);

      res.status(200).json({
        message: `Successfully enrolled in ${course.title}! (${course.enrolledCount}/${limit} seats filled)`,
        course
      });
    } catch (error) {
      res.status(500).json({ message: "Enrollment request failed: " + error.message });
    }
  },

  // Student Withdraw Endpoint
  withdrawEnrollment: async (req, res) => {
    try {
      const { courseId } = req.body;
      const studentId = req.user.id;
      const studentName = req.user.fullName || req.user.name || "Student";

      const course = await Course.findById(courseId);
      if (!course) {
        return res.status(404).json({ message: "Course not found." });
      }

      const initialCount = course.enrolledCount;
      course.enrolledStudents = course.enrolledStudents.filter(
        (s) => s.studentId && s.studentId.toString() !== studentId.toString()
      );
      course.enrolledCount = course.enrolledStudents.length;

      // Feature 1: Automated Waitlist Engine - Auto-promote next student on waitlist if seat freed up
      let promotedStudentName = null;
      if (course.waitlistStudents && course.waitlistStudents.length > 0 && course.enrolledCount < course.maxCapacity) {
        const nextStudent = course.waitlistStudents.shift(); // First-Come, First-Served
        course.enrolledStudents.push({
          studentId: nextStudent.studentId,
          studentName: nextStudent.studentName,
          studentEmail: nextStudent.studentEmail,
          enrolledAt: new Date()
        });
        course.enrolledCount = course.enrolledStudents.length;
        promotedStudentName = nextStudent.studentName;

        // Notify promoted waitlisted student
        await Notification.create({
          recipient: nextStudent.studentId,
          type: "SYSTEM_UPDATE",
          message: `🎉 Great news! A seat opened up in ${course.courseCode} - ${course.title}. You have been automatically enrolled from the waitlist!`
        });
      }

      if (course.enrolledCount < course.maxCapacity && course.status === "Seats Full") {
        course.status = "Offered";
      }

      await course.save();

      res.status(200).json({
        message: promotedStudentName 
          ? `Withdrawn from ${course.courseCode}. Seat automatically auto-promoted to waitlisted student (${promotedStudentName}).`
          : `Successfully withdrawn from ${course.title}.`,
        course
      });
    } catch (error) {
      res.status(500).json({ message: "Withdrawal failed: " + error.message });
    }
  },

  getEnrollmentAnalytics: async (req, res) => {
    try {
      const courses = await Course.find({})
        .select("courseCode title status enrolledCount maxCapacity enrolledStudents waitlistStudents minCapacity capacityOverrideLogs updatedAt");
      
      const totalEnrolled = courses.reduce((sum, c) => sum + (c.enrolledCount || 0), 0);
      const totalCapacity = courses.reduce((sum, c) => sum + (c.maxCapacity || 50), 0);
      const totalWaitlist = courses.reduce((sum, c) => sum + (c.waitlistStudents?.length || 0), 0);
      const seatsFullCourses = courses.filter(c => c.status === "Seats Full" || c.enrolledCount >= (c.maxCapacity || 50)).length;

      res.status(200).json({
        totalEnrolled,
        totalCapacity,
        totalWaitlist,
        seatsFullCourses,
        coursesAnalytics: courses.map(c => ({
          _id: c._id,
          courseCode: c.courseCode,
          title: c.title,
          status: c.status,
          enrolledCount: c.enrolledCount || 0,
          maxCapacity: c.maxCapacity || 50,
          waitlistCount: c.waitlistStudents?.length || 0,
          minCgpa: c.minCgpa || 2.0,
          percentageFilled: Math.round(((c.enrolledCount || 0) / (c.maxCapacity || 50)) * 100),
          enrolledStudents: c.enrolledStudents || [],
          waitlistStudents: c.waitlistStudents || [],
          overrideLogs: c.capacityOverrideLogs || []
        }))
      });
    } catch (error) {
      res.status(500).json({ message: "Error fetching enrollment analytics: " + error.message });
    }
  },

  // Feature 4: Dynamic Seat Allocation Overrides with Emergency Log
  updateCourseCapacity: async (req, res) => {
    try {
      const { courseId } = req.params;
      const { maxCapacity, status, reason, minCgpa } = req.body;
      const adminId = req.user.id;
      const adminName = req.user.fullName || req.user.name || "Head Admin";

      const course = await Course.findById(courseId);
      if (!course) {
        return res.status(404).json({ message: "Course not found." });
      }

      if (minCgpa !== undefined) {
        course.minCgpa = Number(minCgpa);
      }

      if (maxCapacity !== undefined && Number(maxCapacity) !== course.maxCapacity) {
        const prevCap = course.maxCapacity;
        const newCap = Number(maxCapacity);
        course.maxCapacity = newCap;

        // Log emergency override
        course.capacityOverrideLogs.push({
          adminId,
          adminName,
          previousCapacity: prevCap,
          newCapacity: newCap,
          reason: reason || "Capacity adjusted by Head Admin override",
          timestamp: new Date()
        });

        // Feature 1: If capacity expanded, auto-promote waitlisted students
        while (course.waitlistStudents.length > 0 && course.enrolledCount < course.maxCapacity) {
          const nextStudent = course.waitlistStudents.shift();
          course.enrolledStudents.push({
            studentId: nextStudent.studentId,
            studentName: nextStudent.studentName,
            studentEmail: nextStudent.studentEmail,
            enrolledAt: new Date()
          });
          course.enrolledCount = course.enrolledStudents.length;

          await Notification.create({
            recipient: nextStudent.studentId,
            type: "SYSTEM_UPDATE",
            message: `🎉 Capacity expanded for ${course.courseCode}! You have been auto-enrolled from the waitlist.`
          });
        }

        if (course.enrolledCount >= course.maxCapacity) {
          course.status = "Seats Full";
        } else if (course.status === "Seats Full" && course.enrolledCount < course.maxCapacity) {
          course.status = "Offered";
        }
      }

      if (status && ["Offered", "Seats Full", "Not Offered"].includes(status)) {
        course.status = status;
      }

      await course.save();
      res.status(200).json({ message: "Course capacity, gating rules, and override logs updated successfully", course });
    } catch (error) {
      res.status(500).json({ message: "Error updating course capacity: " + error.message });
    }
  },

  // Policy Governance Endpoints
  getPolicy: async (req, res) => {
    try {
      const SystemConfig = require("../models/SystemConfig");
      let config = await SystemConfig.findOne({ key: "default" });
      if (!config) {
        config = await SystemConfig.create({ key: "default" });
      }
      res.status(200).json({
        maxElectiveCap: config.maxElectiveCap || 2,
        domainAllowlist: config.domainAllowlist || ["nu.edu.pk", "fast.edu.pk"],
        rbacRules: config.rbacRules || {
          STUDENT: { canEnroll: true, canWithdraw: true, maxElectives: 2 },
          COUNSELOR: { canViewAnalytics: true, canIntervene: true },
          ADMIN: { canManageCourses: true, canExportRoster: true, canOverrideCapacity: false },
          HEAD_ADMIN: { canManageCourses: true, canExportRoster: true, canOverrideCapacity: true, canManageUsers: true }
        }
      });
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch system policy: " + error.message });
    }
  },

  updatePolicy: async (req, res) => {
    try {
      const SystemConfig = require("../models/SystemConfig");
      const { maxElectiveCap, domainAllowlist, rbacRules } = req.body;

      const updateData = {};
      if (maxElectiveCap !== undefined) updateData.maxElectiveCap = Number(maxElectiveCap);
      if (domainAllowlist !== undefined) updateData.domainAllowlist = domainAllowlist;
      if (rbacRules !== undefined) updateData.rbacRules = rbacRules;

      const config = await SystemConfig.findOneAndUpdate(
        { key: "default" },
        { $set: updateData },
        { returnDocument: "after", upsert: true }
      );

      res.status(200).json({ message: "Institutional Governance Policy saved successfully!", policy: config });
    } catch (error) {
      res.status(500).json({ message: "Failed to save system policy: " + error.message });
    }
  }
};

module.exports = AdminController;