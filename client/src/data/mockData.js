export const careerMatches = [
  { title: "Data Scientist", subtitle: "High alignment with core analytical skills.", match: 94, tag: "Top Match" },
  { title: "Web Developer", subtitle: "Strong foundation in frontend technologies.", match: 88 },
  { title: "UX Researcher", subtitle: "Growing potential in user psychology.", match: 72, cta: "Explore" },
];

export const skillRadar = {
  labels: ["Python/R", "Machine Learning", "Data Viz", "SQL/Databases", "Statistics"],
  market: [85, 82, 70, 78, 80],
  yours: [72, 58, 66, 52, 62],
};

export const electives = [
  {
    code: "CS-452",
    title: "Advanced Machine Learning",
    meta: "Prof. Alan Turing | 3 Credits | Fall Semester",
    tags: ["Neural Networks", "PyTorch", "Deep Learning"],
    match: 9.8,
    status: "WAITLIST",
    statusText: "Waitlist Only (12 students)",
    actionText: "Join Waitlist",
  },
  {
    code: "STAT-310",
    title: "Bayesian Statistical Methods",
    meta: "Prof. Ada Lovelace | 3 Credits | Fall Semester",
    tags: [],
    match: 8.5,
    status: "OPEN",
    statusText: "4 Seats Available",
    actionText: "Enroll Now",
  },
];

export const safetyNet = {
  headline: "Since CS-452 is waitlisted, AI suggests these pre-approved external equivalents to stay on track for your Data Scientist goals.",
  alternatives: [
    {
      title: "Deep Learning Specialization",
      meta: "Coursera • Stanford University",
      badge: "TOP ALTERNATIVE",
      credit: "100% Pre-approved",
      actionText: "View Details",
    },
    {
      title: "PyTorch for Deep Learning",
      meta: "Udemy • ZTM Academy",
      credit: "Requires Petition",
      actionText: "View Details",
    },
  ],
};

export const assessmentTask = {
  title: "Python Data Structures",
  subtitle: "Implement a custom sorting algorithm using dictionaries.",
  description:
    "You are provided with a list of dictionaries representing student records. Each dictionary contains name, grade, and attendance_score.\n\nWrite a function sort_students(records) that sorts the list primarily by grade in descending order. If two students have the same grade, tie-break by attendance_score in descending order.",
  inputExample: [
    { name: "Alice", grade: 85, attendance_score: 90 },
    { name: "Bob", grade: 92, attendance_score: 88 },
    { name: "Charlie", grade: 85, attendance_score: 95 },
  ],
  starterCode: `def sort_students(records):
    """
    Sorts student records by grade (desc), then attendance_score (desc).
    """
    pass  # Write your implementation here
`,
};
export const counselorAlerts = [
  {
    id: "a1",
    name: "Marcus Vance",
    studentId: "882-104-CS",
    badge: "At-Risk",
    alert: "Severe credit deficit for stated 'Computer Science' major track. Missing foundational Math 201 prerequisite.",
  },
  {
    id: "a2",
    name: "Sarah Jenkins",
    studentId: "401-992-BIO",
    badge: "Flagged",
    alert: "Extracurricular activities logged do not align with Pre-Med narrative. High risk of weak application portfolio.",
  },
  {
    id: "a3",
    name: "David Chen",
    studentId: "112-405-UND",
    badge: "Notice",
    alert: "Student has not logged in to goals in over 45 days. Alignment score decaying.",
  },
];

export const cohortStudents = [
  {
    name: "Liam Patel",
    studentId: "449-210-B",
    initials: "LP",
    major: "Architecture",
    alignment: 94,
    recent: "Portfolio Update",
    recentWhen: "2 hours ago",
    status: "Aligned",
    statusTone: "success",
  },
  {
    name: "Marcus Vance",
    studentId: "882-104-CS",
    initials: "MV",
    major: "Computer Sci.",
    alignment: 42,
    recent: "Dropped Course",
    recentWhen: "1 day ago",
    status: "At-Risk",
    statusTone: "danger",
  },
  {
    name: "Emma Kwan",
    studentId: "331-009-U",
    initials: "EK",
    major: "Undeclared",
    alignment: 78,
    recent: "Completed Assmt.",
    recentWhen: "3 days ago",
    status: "Exploring",
    statusTone: "neutral",
  },
  {
    name: "James Wilson",
    studentId: "902-334-E",
    initials: "JW",
    major: "Economics",
    alignment: 88,
    recent: "Internship App",
    recentWhen: "4 days ago",
    status: "Aligned",
    statusTone: "success",
  },
];

export const drawerStudentTemplate = {
  program: "B.S. Computer Science",
  yearLabel: "Junior",
  cgpa: 3.84,
  credits: 86,
  match: 88,
  predictedRole: "Full Stack Engineer",
  focus: "Backend architecture",
  skillLabels: ["Algorithms", "React/UI", "Databases", "Soft Skills", "DevOps", "System Design"],
  skillValues: [72, 84, 70, 66, 62, 74],
};