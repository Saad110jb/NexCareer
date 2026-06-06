/**
 * externalCourseService.js
 *
 * Inbound Data Harvesting Layer (UC-13 / Task 3)
 * ─────────────────────────────────────────────
 * Provides two outbound connectors:
 *   - fetchFromUdemyLive(keyword)    → Udemy Marketplace API (Basic auth)
 *   - fetchFromCourseraLive(keyword) → Coursera API (Bearer token)
 *
 * Both connectors fall back to rich structured mock data when credentials are
 * absent or the external network call fails, so the full caching pipeline works
 * during local development without real API keys.
 *
 * Atomic Cache Upsert:
 *   - upsertCoursesToCache(courses) — runs a MongoDB bulkWrite with
 *     updateOne + upsert:true + $addToSet on matchedSkills.  Duplicate course
 *     entities returned under different keyword queries update dynamically
 *     instead of breaking the compound unique index constraint.
 */

const axios = require("axios");
const ExternalCourseCache = require("../models/ExternalCourseCache");

// ─── UDEMY MOCK DATA (10 courses) ─────────────────────────────────────────────
const UDEMY_MOCK = [
  { externalId: "u-1", title: "The Complete Python Bootcamp From Zero to Hero", description: "Learn Python like a Professional! Start from the basics and go all the way to creating your own applications.", enrollmentLink: "https://www.udemy.com/course/complete-python-bootcamp/", imageUrl: "https://img-c.udemycdn.com/course/480x270/567828_67d0_12.jpg", rating: 4.6, numStudents: 1500000, matchedSkills: [] },
  { externalId: "u-2", title: "Machine Learning A-Z™: AI, Python & R", description: "Learn to create Machine Learning Algorithms in Python and R from two Data Science experts.", enrollmentLink: "https://www.udemy.com/course/machinelearning/", imageUrl: "https://img-c.udemycdn.com/course/480x270/950390_270f_3.jpg", rating: 4.5, numStudents: 900000, matchedSkills: [] },
  { externalId: "u-3", title: "React - The Complete Guide (incl. Hooks, React Router, Redux)", description: "Dive in and learn React.js from scratch! Learn Reactjs, Hooks, Redux, React Routing, Animations, Next.js.", enrollmentLink: "https://www.udemy.com/course/react-the-complete-guide-incl-redux/", imageUrl: "https://img-c.udemycdn.com/course/480x270/1362070_b9a1_2.jpg", rating: 4.7, numStudents: 750000, matchedSkills: [] },
  { externalId: "u-4", title: "The Web Developer Bootcamp 2024", description: "The only course you need to learn web development! HTML, CSS, JS, Node, MongoDB, and more!", enrollmentLink: "https://www.udemy.com/course/the-web-developer-bootcamp/", imageUrl: "https://img-c.udemycdn.com/course/480x270/625204_436a_3.jpg", rating: 4.7, numStudents: 800000, matchedSkills: [] },
  { externalId: "u-5", title: "SQL and PostgreSQL: The Complete Developer's Guide", description: "Become an expert with SQL and PostgreSQL! Store and fetch data, tune queries, and design schemas.", enrollmentLink: "https://www.udemy.com/course/sql-and-postgresql/", imageUrl: "https://img-c.udemycdn.com/course/480x270/2010450_e0c1.jpg", rating: 4.8, numStudents: 400000, matchedSkills: [] },
  { externalId: "u-6", title: "Deep Learning A-Z: Hands-On Artificial Neural Networks", description: "Learn to create Deep Learning Algorithms in Python from two Machine Learning & Data Science experts.", enrollmentLink: "https://www.udemy.com/course/deeplearning/", imageUrl: "https://img-c.udemycdn.com/course/480x270/1151632_de9b.jpg", rating: 4.5, numStudents: 350000, matchedSkills: [] },
  { externalId: "u-7", title: "JavaScript: Understanding the Weird Parts", description: "An advanced JavaScript course for everyone! Scope, closures, prototypes, this, callbacks.", enrollmentLink: "https://www.udemy.com/course/understand-javascript/", imageUrl: "https://img-c.udemycdn.com/course/480x270/364426_366e_5.jpg", rating: 4.7, numStudents: 500000, matchedSkills: [] },
  { externalId: "u-8", title: "Docker and Kubernetes: The Complete Guide", description: "Build, test, and deploy Docker applications with Kubernetes while learning production-style development workflows.", enrollmentLink: "https://www.udemy.com/course/docker-and-kubernetes-the-complete-guide/", imageUrl: "https://img-c.udemycdn.com/course/480x270/1793828_7ba3_7.jpg", rating: 4.6, numStudents: 450000, matchedSkills: [] },
  { externalId: "u-9", title: "Data Science and Machine Learning Bootcamp with R", description: "Learn how to use the R programming language for data science and machine learning.", enrollmentLink: "https://www.udemy.com/course/data-science-and-machine-learning-bootcamp-with-r/", imageUrl: "https://img-c.udemycdn.com/course/480x270/903744_8eb2.jpg", rating: 4.5, numStudents: 270000, matchedSkills: [] },
  { externalId: "u-10", title: "AWS Certified Solutions Architect – Associate 2024", description: "Want to pass the AWS Solutions Architect Associate Exam? Want to become Amazon Web Services Certified?", enrollmentLink: "https://www.udemy.com/course/aws-certified-solutions-architect-associate/", imageUrl: "https://img-c.udemycdn.com/course/480x270/362328_91f3_10.jpg", rating: 4.7, numStudents: 600000, matchedSkills: [] }
];

// ─── COURSERA MOCK DATA (10 courses) ──────────────────────────────────────────
const COURSERA_MOCK = [
  { externalId: "c-1", title: "Machine Learning Specialization", description: "Build ML models with NumPy & scikit-learn, build & train supervised models for prediction & binary classification.", enrollmentLink: "https://www.coursera.org/specializations/machine-learning-introduction", imageUrl: "https://d3njjcbhbojbot.cloudfront.net/api/utilities/v1/imageproxy/https://s3.amazonaws.com/coursera-course-photos/83/e258e0532611e5a5072321239ff4d4/jhep-coursera-course4.png", rating: 4.9, numStudents: 3000000, matchedSkills: [] },
  { externalId: "c-2", title: "Google Data Analytics Professional Certificate", description: "Get professional training designed by Google and have the opportunity to connect with top employers.", enrollmentLink: "https://www.coursera.org/professional-certificates/google-data-analytics", imageUrl: "https://d3njjcbhbojbot.cloudfront.net/api/utilities/v1/imageproxy/https://s3.amazonaws.com/coursera-course-photos/eb/51c0d073724764828f0f46edef8a1d/Course-Logo.png", rating: 4.8, numStudents: 2000000, matchedSkills: [] },
  { externalId: "c-3", title: "Deep Learning Specialization", description: "Become a Machine Learning expert. Master the art of Deep Learning by building neural networks.", enrollmentLink: "https://www.coursera.org/specializations/deep-learning", imageUrl: "https://d3njjcbhbojbot.cloudfront.net/api/utilities/v1/imageproxy/https://s3.amazonaws.com/coursera-course-photos/7c/661e7006a411e681e5e5b03f5e1e04/DeepLearning_AI_Specialization_Thumbnail.png", rating: 4.9, numStudents: 1000000, matchedSkills: [] },
  { externalId: "c-4", title: "IBM Data Science Professional Certificate", description: "Kickstart your career in data science and machine learning. No degree or prior experience required.", enrollmentLink: "https://www.coursera.org/professional-certificates/ibm-data-science", imageUrl: "https://d3njjcbhbojbot.cloudfront.net/api/utilities/v1/imageproxy/https://s3.amazonaws.com/coursera-course-photos/80/89d720b23511e8a0b51d6c2f9cd4e5/IBMSkillsBuild_DataScience_PC_logo.png", rating: 4.6, numStudents: 800000, matchedSkills: [] },
  { externalId: "c-5", title: "Python for Everybody Specialization", description: "Learn to Program and Analyze Data with Python. Develop programs to gather, clean, analyze, and visualize data.", enrollmentLink: "https://www.coursera.org/specializations/python", imageUrl: "https://d3njjcbhbojbot.cloudfront.net/api/utilities/v1/imageproxy/https://s3.amazonaws.com/coursera-course-photos/08/33f720502a11e59e72391aa537f5c9/pythonlearn_thumbnail_1x1.png", rating: 4.8, numStudents: 1500000, matchedSkills: [] },
  { externalId: "c-6", title: "Full-Stack Web Development with React Specialization", description: "Multiplatform Mobile App Development, Server-side Development with NodeJS, Express and MongoDB.", enrollmentLink: "https://www.coursera.org/specializations/full-stack-react", imageUrl: "https://d3njjcbhbojbot.cloudfront.net/api/utilities/v1/imageproxy/https://s3.amazonaws.com/coursera-course-photos/6e/9f8880d55011e8bb5af5a50baf7d94/HKUSTFullStack_Coursera_Web_Development_with_React.jpg", rating: 4.6, numStudents: 200000, matchedSkills: [] },
  { externalId: "c-7", title: "Cloud Computing Specialization", description: "Design, implement, and manage cloud computing infrastructure and applications on major cloud providers.", enrollmentLink: "https://www.coursera.org/specializations/cloud-computing", imageUrl: "https://d3njjcbhbojbot.cloudfront.net/api/utilities/v1/imageproxy/https://s3.amazonaws.com/coursera-course-photos/3f/abcc4055e111e5bd3ebe4dcc3a7e04/Cloud-Computing.jpg", rating: 4.5, numStudents: 300000, matchedSkills: [] },
  { externalId: "c-8", title: "Applied Data Science with Python Specialization", description: "The 5 courses in this University of Michigan specialization introduce learners to data science through the python programming language.", enrollmentLink: "https://www.coursera.org/specializations/data-science-python", imageUrl: "https://d3njjcbhbojbot.cloudfront.net/api/utilities/v1/imageproxy/https://s3.amazonaws.com/coursera-course-photos/b4/e1e3e0f82811e8bc8aea1d2e89ea50/pythonDataSci.png", rating: 4.6, numStudents: 500000, matchedSkills: [] },
  { externalId: "c-9", title: "Algorithms Specialization", description: "Algorithms are the heart of computer science, and the subject has countless practical applications as well as intellectual depth.", enrollmentLink: "https://www.coursera.org/specializations/algorithms", imageUrl: "https://d3njjcbhbojbot.cloudfront.net/api/utilities/v1/imageproxy/https://s3.amazonaws.com/coursera-course-photos/f6/b3c51045cd11e6a3b6af96a01d8e89/MAIN-TILE.png", rating: 4.8, numStudents: 600000, matchedSkills: [] },
  { externalId: "c-10", title: "Natural Language Processing Specialization", description: "Break into NLP. Master cutting-edge NLP techniques through four hands-on courses!", enrollmentLink: "https://www.coursera.org/specializations/natural-language-processing", imageUrl: "https://d3njjcbhbojbot.cloudfront.net/api/utilities/v1/imageproxy/https://s3.amazonaws.com/coursera-course-photos/37/84b2e0f65b11e8bef0af3bfb7c4c26/NLP_Thumb.png", rating: 4.7, numStudents: 400000, matchedSkills: [] }
];

/**
 * Filters mock courses to include keyword in matchedSkills.
 * @param {Array} mockList
 * @param {string} keyword
 * @returns {Array}
 */
function tagMockWithKeyword(mockList, keyword) {
  const skills = keyword
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  return mockList.map(c => ({ ...c, matchedSkills: skills }));
}

/**
 * Udemy Connector Utility
 *
 * Sends an outbound axios.get to https://www.udemy.com/api-2.0/courses/
 * with dynamic Basic HTTP auth from UDEMY_CLIENT_ID:UDEMY_CLIENT_SECRET.
 * Maps Udemy fields → local payload using official parameter names:
 *   id → externalId, title → title, headline → description,
 *   url → https://www.udemy.com${course.url}
 *
 * Falls back to structured mock data if credentials are absent or the
 * external call fails.
 *
 * @param {string} keyword - Search term for the Udemy course search
 * @returns {Promise<Array>} Normalised course objects
 */
async function fetchFromUdemyLive(keyword = "programming") {
  const clientId = process.env.UDEMY_CLIENT_ID;
  const clientSecret = process.env.UDEMY_CLIENT_SECRET;

  if (!clientId || !clientSecret || clientId === "your_udemy_client_id") {
    console.log("[ExternalCourseService] ⚠  Udemy credentials absent — returning mock fallback data.");
    return tagMockWithKeyword(UDEMY_MOCK, keyword);
  }

  try {
    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const response = await axios.get("https://www.udemy.com/api-2.0/courses/", {
      headers: {
        Authorization: `Basic ${credentials}`,
        Accept: "application/json"
      },
      params: {
        search: keyword,
        page_size: 10,
        "fields[course]": "id,title,headline,url,image_480x270,rating,num_subscribers"
      },
      timeout: 8000
    });

    const results = response.data.results || [];
    console.log(`[ExternalCourseService] Udemy live → ${results.length} courses for "${keyword}"`);

    return results.map(course => ({
      platform: "Udemy",
      externalId: String(course.id),
      title: course.title,
      description: course.headline || "",
      enrollmentLink: `https://www.udemy.com${course.url}`,
      imageUrl: course.image_480x270 || "",
      rating: course.rating || 0,
      numStudents: course.num_subscribers || 0,
      matchedSkills: keyword.toLowerCase().split(/\s+/).filter(Boolean),
      lastSyncedAt: new Date()
    }));
  } catch (err) {
    console.warn(`[ExternalCourseService] Udemy live fetch failed (${err.message}) — returning mock fallback.`);
    return tagMockWithKeyword(UDEMY_MOCK, keyword);
  }
}

/**
 * Coursera Connector Utility
 *
 * Sends an adjacent request to https://api.coursera.org/api/courses.v1
 * using the system's COURSERA_API_KEY Bearer token.
 * Maps Coursera fields → local payload:
 *   id → externalId, name → title, description, slug → enrollment URL
 *
 * Falls back to structured mock data if the API key is absent or the
 * external call fails.
 *
 * @param {string} keyword - Search term for the Coursera course search
 * @returns {Promise<Array>} Normalised course objects
 */
async function fetchFromCourseraLive(keyword = "programming") {
  const apiKey = process.env.COURSERA_API_KEY;

  if (!apiKey || apiKey === "your_coursera_api_key") {
    console.log("[ExternalCourseService] ⚠  Coursera API key absent — returning mock fallback data.");
    return tagMockWithKeyword(COURSERA_MOCK, keyword);
  }

  try {
    const response = await axios.get("https://api.coursera.org/api/courses.v1", {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json"
      },
      params: {
        q: "search",
        query: keyword,
        limit: 10,
        fields: "name,description,slug,photoUrl"
      },
      timeout: 8000
    });

    const elements = response.data.elements || [];
    console.log(`[ExternalCourseService] Coursera live → ${elements.length} courses for "${keyword}"`);

    return elements.map(course => ({
      platform: "Coursera",
      externalId: String(course.id),
      title: course.name,
      description: course.description || "",
      enrollmentLink: `https://www.coursera.org/learn/${course.slug}`,
      imageUrl: course.photoUrl || "",
      rating: 0,
      numStudents: 0,
      matchedSkills: keyword.toLowerCase().split(/\s+/).filter(Boolean),
      lastSyncedAt: new Date()
    }));
  } catch (err) {
    console.warn(`[ExternalCourseService] Coursera live fetch failed (${err.message}) — returning mock fallback.`);
    return tagMockWithKeyword(COURSERA_MOCK, keyword);
  }
}

/**
 * Atomic Cache Upsert Processing
 *
 * Accepts the merged results array from both external feeds and executes a
 * MongoDB bulkWrite() with $addToSet for matchedSkills.  This ensures:
 *   1. Duplicate course entities returned under different keyword queries update
 *      dynamically instead of breaking the compound unique index constraint.
 *   2. Skills accumulated across multiple syncs are deduplicated per course.
 *
 * @param {Array} courses - Normalised course objects from either platform
 * @returns {Promise<{upserted: number, modified: number, total: number}>}
 */
async function upsertCoursesToCache(courses) {
  if (!courses || courses.length === 0) {
    return { upserted: 0, modified: 0, total: 0 };
  }

  const ops = courses.map(course => ({
    updateOne: {
      filter: {
        platform: course.platform,
        externalId: String(course.externalId)
      },
      update: {
        $set: {
          title: course.title,
          description: course.description || "",
          enrollmentLink: course.enrollmentLink,
          imageUrl: course.imageUrl || "",
          rating: course.rating || 0,
          numStudents: course.numStudents || 0,
          lastSyncedAt: course.lastSyncedAt || new Date()
        },
        $addToSet: {
          matchedSkills: { $each: (course.matchedSkills || []).map(s => s.toLowerCase().trim()).filter(Boolean) }
        },
        $setOnInsert: {
          platform: course.platform,
          externalId: String(course.externalId)
        }
      },
      upsert: true
    }
  }));

  const result = await ExternalCourseCache.bulkWrite(ops, { ordered: false });

  return {
    upserted: result.upsertedCount || 0,
    modified: result.modifiedCount || 0,
    total: courses.length
  };
}

/**
 * Sync Orchestrator
 *
 * Calls both Udemy and Coursera fetchers in parallel via Promise.allSettled,
 * merges results arrays from both feeds, then upserts to the cache.
 *
 * @param {string} keyword - Keyword to pass to both platform APIs
 * @returns {Promise<{keyword, udemyCount, courseraCount, upserted, modified, total}>}
 */
async function syncExternalCourses(keyword = "programming") {
  console.log(`[ExternalCourseService] Starting sync for keyword: "${keyword}"`);

  const [udemyResult, courseraResult] = await Promise.allSettled([
    fetchFromUdemyLive(keyword),
    fetchFromCourseraLive(keyword)
  ]);

  const udemyCourses = udemyResult.status === "fulfilled" ? udemyResult.value : [];
  const courseraCourses = courseraResult.status === "fulfilled" ? courseraResult.value : [];

  if (udemyResult.status === "rejected") {
    console.error("[ExternalCourseService] Udemy fetch rejected:", udemyResult.reason);
  }
  if (courseraResult.status === "rejected") {
    console.error("[ExternalCourseService] Coursera fetch rejected:", courseraResult.reason);
  }

  // Tag platform for all courses (mock data items don't carry platform field)
  const taggedUdemy = udemyCourses.map(c => ({ ...c, platform: c.platform || "Udemy" }));
  const taggedCoursera = courseraCourses.map(c => ({ ...c, platform: c.platform || "Coursera" }));
  const merged = [...taggedUdemy, ...taggedCoursera];

  const stats = await upsertCoursesToCache(merged);

  console.log(`[ExternalCourseService] Sync complete — upserted: ${stats.upserted}, modified: ${stats.modified}, total: ${stats.total}`);

  return {
    keyword,
    udemyCount: udemyCourses.length,
    courseraCount: courseraCourses.length,
    ...stats
  };
}

module.exports = {
  fetchFromUdemyLive,
  fetchFromCourseraLive,
  upsertCoursesToCache,
  syncExternalCourses,
  // Exported for tests
  UDEMY_MOCK,
  COURSERA_MOCK
};
