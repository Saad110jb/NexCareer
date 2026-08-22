import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { api } from "./api";

// ═══════════════════════════════════════════════════════════════════════════════
// CAREER ARCHETYPE ENGINE
// Maps vague student interests into concrete career paths, skills, electives,
// assessment tags, and personalized action briefs.
// ═══════════════════════════════════════════════════════════════════════════════

const CAREER_ARCHETYPES = {
  web_dev: {
    keywords: [
      "web", "react", "node", "javascript", "frontend", "backend", "fullstack",
      "full-stack", "html", "css", "express", "vue", "angular", "next.js",
      "typescript", "tailwind", "bootstrap", "api", "rest", "graphql",
      "website", "webapp", "web app", "developer", "mern", "mean"
    ],
    label: "Full Stack Engineer",
    matches: [
      { title: "Full Stack Engineer", sub: "High alignment with modern web development skills.", match: 96, tag: "Top Match" },
      { title: "Frontend Developer", sub: "Strong foundation in React, Vue & UI systems.", match: 91 },
      { title: "Backend Engineer", sub: "Growing potential in server-side architecture.", match: 82, cta: "Explore" },
    ],
    radar: {
      labels: ["React/Vue", "Node.js/Backend", "Databases", "DevOps/CI", "UI/UX"],
      market: [88, 85, 75, 70, 80],
      yours: [72, 60, 55, 40, 65],
    },
    radarTitle: "Full Stack Engineer Role Analysis",
    actionBrief: "Your strongest growth lever is Node.js/Backend. Build one REST API project and your match score can reach 99% within 2 weeks.",
    actionItems: [
      { title: "Build a REST API", sub: "Express + MongoDB • 2–3 hours" },
      { title: "Deploy to Vercel/Render", sub: "Ship your first full-stack project live." },
    ],
    electives: [
      {
        code: "CS-480", title: "Advanced Web Technologies",
        meta: "Prof. Tim Berners-Lee • 3 Credits • Fall",
        tags: ["React", "Node.js", "Full Stack"],
        status: "3 Seats Available", match: 9.9, action: "Enroll Now",
      },
      {
        code: "SE-310", title: "Software Architecture & Design Patterns",
        meta: "Prof. Martin Fowler • 3 Credits • Fall",
        tags: ["Design Patterns", "Microservices", "REST"],
        status: "5 Seats Available", match: 8.7, action: "Enroll Now",
      },
      {
        code: "CS-440", title: "Cloud-Native Application Development",
        meta: "Prof. Kelsey Hightower • 3 Credits • Spring",
        tags: ["Docker", "Kubernetes", "CI/CD"],
        status: "Waitlist Only (4 students)", match: 7.5, action: "Join Waitlist", danger: true,
      },
    ],
    careerGoal: "Full Stack Engineer",
    assessmentTags: [
      "Lists", "Dictionaries", "String Manipulation", "Functions",
      "Object Oriented Programming", "REST APIs", "DOM Manipulation",
      "Async Programming", "Data Structures", "Recursion",
    ],
  },

  ai_engineer: {
    keywords: [
      "ai", "artificial intelligence", "machine learning", "ml", "nlp", "natural language processing",
      "llms", "rag", "pytorch", "tensorflow", "opencv", "yolo", "chromadb", "retrieval-augmented",
      "generation", "deep learning", "vector", "neural networks", "models"
    ],
    label: "AI & ML Engineer",
    matches: [
      { title: "AI & ML Engineer", sub: "High alignment with model training, LLMs & PyTorch skills.", match: 98, tag: "Top Match" },
      { title: "NLP Specialist", sub: "Strong foundation in Transformers, RAG & Vector Search.", match: 92 },
      { title: "Computer Vision Engineer", sub: "Growing potential in OpenCV, YOLO & Deep Learning.", match: 86, cta: "Explore" },
    ],
    radar: {
      labels: ["PyTorch/TensorFlow", "LLMs & RAG", "Computer Vision", "NLP & Transformers", "Vector DBs"],
      market: [92, 90, 85, 88, 80],
      yours: [82, 85, 78, 80, 72],
    },
    radarTitle: "AI & ML Engineer Role Analysis",
    actionBrief: "Your strongest alignment is in AI & Natural Language Processing. Building a RAG pipeline with Vector Search elevates your score to 99%.",
    actionItems: [
      { title: "Deploy RAG Pipeline", sub: "FastAPI + ChromaDB + PyTorch • 2–3 hours" },
      { title: "Fine-tune LLM Model", sub: "Hugging Face Transformers study path." },
    ],
    electives: [
      {
        code: "CSE-848", title: "Generative AI and Applications",
        meta: "3 Credits • Artificial Intelligence, NLP",
        tags: ["tokenization", "RAG", "PyTorch"],
        status: "Offered", match: 9.8, action: "Enroll Now",
      },
      {
        code: "CS-470", title: "Natural Language Processing",
        meta: "3 Credits • Spring",
        tags: ["NLP", "Transformers", "BERT"],
        status: "Offered", match: 9.2, action: "Enroll Now",
      },
    ],
    careerGoal: "AI & ML Engineer",
    assessmentTags: [
      "Natural Language Processing", "Machine Learning", "PyTorch", "TensorFlow", "Deep Learning"
    ],
  },

  data_science: {
    keywords: [
      "data", "machine learning", "ml", "ai", "artificial intelligence",
      "statistics", "python", "pandas", "numpy", "tensorflow", "pytorch",
      "analytics", "visualization", "deep learning", "neural", "nlp",
      "natural language", "computer vision", "regression", "classification",
      "scientist", "analysis", "big data", "mining"
    ],
    label: "Data Scientist",
    matches: [
      { title: "Data Scientist", sub: "High alignment with analytical & ML skills.", match: 94, tag: "Top Match" },
      { title: "ML Engineer", sub: "Strong foundation in model training & deployment.", match: 88 },
      { title: "Data Analyst", sub: "Growing potential in business intelligence.", match: 76, cta: "Explore" },
    ],
    radar: {
      labels: ["Python/R", "Machine Learning", "Data Viz", "SQL/Databases", "Statistics"],
      market: [85, 82, 70, 78, 80],
      yours: [62, 48, 55, 45, 50],
    },
    radarTitle: "Data Scientist Role Analysis",
    actionBrief: "Your strongest growth lever is SQL + Pandas. Complete one end-to-end data pipeline project and your match score jumps noticeably within 2 weeks.",
    actionItems: [
      { title: "Complete a Kaggle Challenge", sub: "Pandas + Scikit-learn • 3–4 hours" },
      { title: "Build an EDA Dashboard", sub: "Matplotlib + Seaborn visualization project." },
    ],
    electives: [
      {
        code: "CS-452", title: "Advanced Machine Learning",
        meta: "Prof. Alan Turing • 3 Credits • Fall",
        tags: ["Neural Networks", "PyTorch", "Deep Learning"],
        status: "Waitlist Only (12 students)", match: 9.8, action: "Join Waitlist", danger: true,
      },
      {
        code: "STAT-310", title: "Bayesian Statistical Methods",
        meta: "Prof. Ada Lovelace • 3 Credits • Fall",
        tags: ["Probabilistic Models", "Statistics"],
        status: "4 Seats Available", match: 8.5, action: "Enroll Now",
      },
      {
        code: "CS-470", title: "Natural Language Processing",
        meta: "Prof. Yann LeCun • 3 Credits • Spring",
        tags: ["NLP", "Transformers", "BERT"],
        status: "6 Seats Available", match: 8.2, action: "Enroll Now",
      },
    ],
    careerGoal: "Data Scientist",
    assessmentTags: [
      "Lists", "Dictionaries", "Sorting", "String Manipulation",
      "Recursion", "Loops", "Functions", "List Comprehension",
      "Data Structures", "Object Oriented Programming",
    ],
  },

  mobile_dev: {
    keywords: [
      "mobile", "android", "ios", "flutter", "react native", "kotlin",
      "swift", "app", "apps", "dart", "xcode", "play store", "app store",
      "cross-platform", "responsive"
    ],
    label: "Mobile App Developer",
    matches: [
      { title: "Mobile App Developer", sub: "High alignment with cross-platform mobile skills.", match: 93, tag: "Top Match" },
      { title: "iOS Developer", sub: "Strong potential in Apple ecosystem.", match: 85 },
      { title: "Frontend Developer", sub: "Transferable UI/UX knowledge.", match: 74, cta: "Explore" },
    ],
    radar: {
      labels: ["React Native/Flutter", "Swift/Kotlin", "UI/UX Design", "APIs & Networking", "State Management"],
      market: [82, 78, 80, 75, 72],
      yours: [60, 45, 58, 50, 42],
    },
    radarTitle: "Mobile App Developer Role Analysis",
    actionBrief: "Your strongest growth lever is building a cross-platform app with Flutter or React Native. Ship one app to a store and your match score skyrockets.",
    actionItems: [
      { title: "Build a Todo App in Flutter", sub: "Dart + Material Design • 2–3 hours" },
      { title: "Publish to Play Store", sub: "Ship your first mobile app live." },
    ],
    electives: [
      {
        code: "CS-460", title: "Mobile Application Development",
        meta: "Prof. Craig Federighi • 3 Credits • Fall",
        tags: ["React Native", "Flutter", "Mobile UI"],
        status: "6 Seats Available", match: 9.6, action: "Enroll Now",
      },
      {
        code: "CS-435", title: "Human-Computer Interaction",
        meta: "Prof. Don Norman • 3 Credits • Spring",
        tags: ["UX Research", "Prototyping", "Usability"],
        status: "8 Seats Available", match: 8.1, action: "Enroll Now",
      },
    ],
    careerGoal: "Mobile App Developer",
    assessmentTags: [
      "Functions", "Object Oriented Programming", "Data Structures",
      "Loops", "String Manipulation", "Lists", "Dictionaries",
      "Async Programming", "Recursion", "Sorting",
    ],
  },

  cybersecurity: {
    keywords: [
      "security", "cyber", "penetration", "ethical hacking", "hacking",
      "cryptography", "network", "firewall", "vulnerability", "malware",
      "forensics", "soc", "siem", "infosec", "encryption", "secure",
      "pen testing", "threat"
    ],
    label: "Cybersecurity Analyst",
    matches: [
      { title: "Cybersecurity Analyst", sub: "High alignment with security & threat analysis.", match: 92, tag: "Top Match" },
      { title: "Penetration Tester", sub: "Strong potential in offensive security.", match: 86 },
      { title: "Security Engineer", sub: "Growing foundation in secure architecture.", match: 78, cta: "Explore" },
    ],
    radar: {
      labels: ["Network Security", "Cryptography", "Pen Testing", "Incident Response", "Compliance"],
      market: [85, 80, 78, 75, 72],
      yours: [55, 48, 40, 45, 35],
    },
    radarTitle: "Cybersecurity Analyst Role Analysis",
    actionBrief: "Start with a TryHackMe or HackTheBox challenge to build practical pen-testing skills. Combine with a CompTIA Security+ study plan for rapid growth.",
    actionItems: [
      { title: "Complete a CTF Challenge", sub: "TryHackMe or HackTheBox • 2–3 hours" },
      { title: "Study CompTIA Security+", sub: "Industry standard certification path." },
    ],
    electives: [
      {
        code: "CS-490", title: "Network Security & Cryptography",
        meta: "Prof. Bruce Schneier • 3 Credits • Fall",
        tags: ["Cryptography", "Network Security", "Protocols"],
        status: "5 Seats Available", match: 9.5, action: "Enroll Now",
      },
      {
        code: "CS-492", title: "Ethical Hacking & Penetration Testing",
        meta: "Prof. Kevin Mitnick • 3 Credits • Spring",
        tags: ["Pen Testing", "Vulnerability Assessment"],
        status: "Waitlist Only (8 students)", match: 9.1, action: "Join Waitlist", danger: true,
      },
    ],
    careerGoal: "Cybersecurity Analyst",
    assessmentTags: [
      "Functions", "String Manipulation", "Loops", "Data Structures",
      "Object Oriented Programming", "Recursion", "Sorting",
      "Dictionaries", "Lists", "List Comprehension",
    ],
  },

  devops_cloud: {
    keywords: [
      "devops", "cloud", "aws", "docker", "kubernetes", "ci/cd", "terraform",
      "infrastructure", "deployment", "azure", "gcp", "linux", "server",
      "pipeline", "automation", "jenkins", "ansible", "monitoring",
      "sre", "reliability"
    ],
    label: "DevOps / Cloud Engineer",
    matches: [
      { title: "DevOps Engineer", sub: "High alignment with CI/CD & infrastructure automation.", match: 91, tag: "Top Match" },
      { title: "Cloud Architect", sub: "Strong potential in distributed systems.", match: 84 },
      { title: "Site Reliability Engineer", sub: "Growing potential in observability.", match: 76, cta: "Explore" },
    ],
    radar: {
      labels: ["Docker/K8s", "CI/CD Pipelines", "Cloud Platforms", "Linux/Scripting", "Monitoring"],
      market: [85, 82, 80, 78, 72],
      yours: [55, 45, 50, 60, 38],
    },
    radarTitle: "DevOps Engineer Role Analysis",
    actionBrief: "Dockerize an existing project and set up a GitHub Actions CI/CD pipeline. This alone can push your match score significantly higher.",
    actionItems: [
      { title: "Dockerize a Project", sub: "Create Dockerfile + docker-compose • 1–2 hours" },
      { title: "Set Up GitHub Actions", sub: "Automate testing and deployment." },
    ],
    electives: [
      {
        code: "CS-475", title: "Cloud Computing & Distributed Systems",
        meta: "Prof. Werner Vogels • 3 Credits • Fall",
        tags: ["AWS", "Distributed Systems", "Scalability"],
        status: "4 Seats Available", match: 9.4, action: "Enroll Now",
      },
      {
        code: "SE-320", title: "DevOps & Continuous Delivery",
        meta: "Prof. Gene Kim • 3 Credits • Spring",
        tags: ["CI/CD", "Docker", "Kubernetes"],
        status: "6 Seats Available", match: 8.8, action: "Enroll Now",
      },
    ],
    careerGoal: "DevOps / Cloud Engineer",
    assessmentTags: [
      "Functions", "Loops", "String Manipulation", "Data Structures",
      "Object Oriented Programming", "Recursion", "Dictionaries",
      "Lists", "Sorting", "List Comprehension",
    ],
  },

  game_dev: {
    keywords: [
      "game", "unity", "unreal", "3d", "graphics", "opengl", "animation",
      "gaming", "game development", "game design", "c#", "godot", "shader",
      "rendering", "physics engine", "sprite", "gameplay"
    ],
    label: "Game Developer",
    matches: [
      { title: "Game Developer", sub: "High alignment with interactive media & engine skills.", match: 90, tag: "Top Match" },
      { title: "Graphics Programmer", sub: "Strong potential in rendering & shaders.", match: 83 },
      { title: "Technical Artist", sub: "Growing bridge between art & code.", match: 72, cta: "Explore" },
    ],
    radar: {
      labels: ["Game Engines", "C++/C#", "3D Math/Physics", "Shader Programming", "Design Patterns"],
      market: [85, 82, 78, 72, 75],
      yours: [55, 50, 42, 35, 48],
    },
    radarTitle: "Game Developer Role Analysis",
    actionBrief: "Build a small 2D game in Unity or Godot. Completing one game jam project is the fastest way to boost your portfolio and match score.",
    actionItems: [
      { title: "Build a 2D Platformer", sub: "Unity or Godot • 4–6 hours" },
      { title: "Join a Game Jam", sub: "Ludum Dare or Global Game Jam." },
    ],
    electives: [
      {
        code: "CS-465", title: "Game Development & Engine Programming",
        meta: "Prof. John Carmack • 3 Credits • Fall",
        tags: ["Unity", "C#", "Game Physics"],
        status: "3 Seats Available", match: 9.7, action: "Enroll Now",
      },
      {
        code: "CS-455", title: "Computer Graphics & Visualization",
        meta: "Prof. Ed Catmull • 3 Credits • Spring",
        tags: ["OpenGL", "Shaders", "3D Rendering"],
        status: "Waitlist Only (6 students)", match: 8.4, action: "Join Waitlist", danger: true,
      },
    ],
    careerGoal: "Game Developer",
    assessmentTags: [
      "Object Oriented Programming", "Data Structures", "Loops",
      "Functions", "Recursion", "Sorting", "Lists",
      "String Manipulation", "Dictionaries", "List Comprehension",
    ],
  },
};

/**
 * Scores all career archetypes against the student's profile data and returns
 * the best-matching archetype. Works with vague inputs like "I want to be a web developer".
 *
 * Scoring strategy:
 * 1. Combine interests, skills, and rawInputText into a single search corpus
 * 2. For each archetype, count how many keywords appear in the corpus
 * 3. The archetype with the highest score wins
 * 4. If no archetype scores > 0, fallback to data_science
 */
export function detectCareerArchetype(interests = [], skills = [], rawInputText = "") {
  // Build a single lowercase string from all profile signals
  const corpus = [
    ...interests,
    ...skills,
    rawInputText,
  ]
    .join(" ")
    .toLowerCase();

  if (!corpus.trim()) {
    return CAREER_ARCHETYPES.data_science;
  }

  let bestKey = "data_science";
  let bestScore = 0;

  for (const [key, archetype] of Object.entries(CAREER_ARCHETYPES)) {
    let score = 0;
    for (const keyword of archetype.keywords) {
      if (corpus.includes(keyword)) {
        score++;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestKey = key;
    }
  }

  return CAREER_ARCHETYPES[bestKey];
}

// ═══════════════════════════════════════════════════════════════════════════════
// REACT CONTEXT
// ═══════════════════════════════════════════════════════════════════════════════

const StudentProfileContext = createContext(null);

export function StudentProfileProvider({ children }) {
  const [profileData, setProfileData] = useState(null);
  const [archetype, setArchetype] = useState(CAREER_ARCHETYPES.data_science);
  const [loading, setLoading] = useState(true);

  const fetchAndDetect = useCallback(async () => {
    try {
      const data = await api.profile.get();
      setProfileData(data);
      const detected = detectCareerArchetype(
        data?.interests || [],
        data?.skills || [],
        data?.rawInputText || ""
      );
      setArchetype(detected);
    } catch (err) {
      console.error("Failed to load student profile for context:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAndDetect();
  }, [fetchAndDetect]);

  const refreshProfile = useCallback(async () => {
    await fetchAndDetect();
  }, [fetchAndDetect]);

  return (
    <StudentProfileContext.Provider value={{ profileData, archetype, loading, refreshProfile }}>
      {children}
    </StudentProfileContext.Provider>
  );
}

export function useStudentProfile() {
  const ctx = useContext(StudentProfileContext);
  if (!ctx) {
    throw new Error("useStudentProfile must be used inside <StudentProfileProvider>");
  }
  return ctx;
}
