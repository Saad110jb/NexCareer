import React, { useMemo, useState, useEffect, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, FlaskConical, LayoutDashboard, MessageSquare, Send, User, Sparkles, Plus, Award, Upload, FileText, Image } from "lucide-react";
import { Button, Card, Chip, Input, Page, ProgressRing, Shell } from "../ui";
import { api } from "../services/api";

import { Radar } from "react-chartjs-2";
import {
  Chart as ChartJS,
  RadialLinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
} from "chart.js";
import Editor from "@monaco-editor/react";

ChartJS.register(RadialLinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

export default function Student() {
  const { view } = useParams();
  const current = view || "dashboard";
  const navigate = useNavigate();

  const navItems = useMemo(
    () => [
      { to: "/student/dashboard", label: "Dashboard", icon: <LayoutDashboard size={18} /> },
      { to: "/student/electives", label: "Electives", icon: <BookOpen size={18} /> },
      { to: "/student/assessment", label: "Assessment Lab", icon: <FlaskConical size={18} /> },
      { to: "/student/profile", label: "Profile", icon: <User size={18} /> },
    ],
    []
  );

  const rightPane = (
    <Card className="cardPad">
      <div className="cardTitle">Recommended Actions</div>
      <div className="muted mt8">
        Improve SQL fundamentals and ship one portfolio project aligned with your Top Match.
      </div>
      <div className="actions mt16">
        <div className="action">
          <span className="dot" />
          <div>
            <div className="aTitle">Update Learning Path</div>
            <div className="aSub">Refine your next 14 days plan.</div>
          </div>
        </div>
        <div className="action">
          <span className="dot" />
          <div>
            <div className="aTitle">Start SQL Micro-Project</div>
            <div className="aSub">1–2 hours • confidence quickly.</div>
          </div>
        </div>
      </div>
      <Button className="btnWide mt16">Update Learning Path</Button>
    </Card>
  );

  return (
    <Shell
      accent="blue"
      brandSub="Student"
      title={current === "profile" ? "Profile Management" : "Career GPS"}
      navItems={navItems}
      rightPane={current === "dashboard" ? rightPane : null}
    >
      <Page>
        {current === "dashboard" && <StudentDashboard />}
        {current === "electives" && <StudentElectives />}
        {current === "assessment" && <StudentAssessment />}
        {current === "profile" && <StudentProfile />}

        {/* tiny footer nav to feel like a real app */}
        <div className="miniNav mt16">
          <Button variant="ghost" onClick={() => navigate("/student/dashboard")}>Dashboard</Button>
          <Button variant="ghost" onClick={() => navigate("/student/electives")}>Electives</Button>
          <Button variant="ghost" onClick={() => navigate("/student/assessment")}>Assessment</Button>
          <Button variant="ghost" onClick={() => navigate("/student/profile")}>Profile</Button>
        </div>

        <StudentChat />
      </Page>
    </Shell>
  );
}

function StudentDashboard() {
  const matches = [
    { title: "Data Scientist", sub: "High alignment with analytical skills.", match: 94, tag: "Top Match" },
    { title: "Web Developer", sub: "Strong foundation in frontend technologies.", match: 88 },
    { title: "UX Researcher", sub: "Growing potential in user psychology.", match: 72, cta: "Explore" },
  ];

  const radar = {
    labels: ["Python/R", "Machine Learning", "Data Viz", "SQL/Databases", "Statistics"],
    market: [85, 82, 70, 78, 80],
    yours: [72, 58, 66, 52, 62],
  };

  const data = {
    labels: radar.labels,
    datasets: [
      {
        label: "Market Required",
        data: radar.market,
        borderColor: "rgba(37, 99, 235, 1)",
        backgroundColor: "rgba(37, 99, 235, 0.12)",
        borderWidth: 2,
      },
      {
        label: "Your Skills",
        data: radar.yours,
        borderColor: "rgba(34, 197, 94, 1)",
        backgroundColor: "rgba(34, 197, 94, 0.14)",
        borderWidth: 2,
      },
    ],
  };

  const options = {
    responsive: true,
    plugins: { legend: { position: "top" } },
    scales: {
      r: {
        beginAtZero: true,
        suggestedMax: 100,
        ticks: { display: false },
        grid: { color: "rgba(15,23,42,0.10)" },
        angleLines: { color: "rgba(15,23,42,0.10)" },
      },
    },
  };

  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">AI Career Predictions</h2>
        <p className="muted">Based on your recent Assessment Lab results and elective trajectory.</p>
      </div>

      <div className="grid3">
        {matches.map((m, i) => (
          <motion.div
            key={m.title}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06, duration: 0.32, ease: "easeOut" }}
          >
            <Card className="cardPad hoverLift">
              <div className="rowBetween">
                <div>
                  <div className="cardTitle">{m.title}</div>
                  <div className="cardSub">{m.sub}</div>
                </div>
                {m.tag ? <Chip tone="info">{m.tag}</Chip> : null}
              </div>

              <div className="rowBetween mt16">
                <ProgressRing value={m.match} />
                <Button variant="outline">{m.cta ?? "View Path"}</Button>
              </div>
            </Card>
          </motion.div>
        ))}
      </div>

      <div className="gridMain mt16">
        <Card className="cardPad">
          <div className="cardTitle">Skill Gap Radar</div>
          <div className="muted mt6">Data Scientist Role Analysis</div>
          <div className="chartWrap">
            <Radar data={data} options={options} />
          </div>
        </Card>

        <Card className="cardPad">
          <div className="cardTitle">NexAI Brief</div>
          <div className="muted mt8">
            Your strongest growth lever is <b>SQL</b>. If you improve SQL + one backend project,
            your match score can increase noticeably within 2 weeks.
          </div>
          <div className="mt16">
            <Chip tone="success">Actionable</Chip>
            <Chip tone="neutral" style={{ marginLeft: 8 }}>Personalized</Chip>
          </div>
        </Card>
      </div>
    </>
  );
}

function StudentElectives() {
  const electives = [
    {
      code: "CS-452",
      title: "Advanced Machine Learning",
      meta: "Prof. Alan Turing • 3 Credits • Fall",
      tags: ["Neural Networks", "PyTorch", "Deep Learning"],
      status: "Waitlist Only (12 students)",
      match: 9.8,
      action: "Join Waitlist",
      danger: true,
    },
    {
      code: "STAT-310",
      title: "Bayesian Statistical Methods",
      meta: "Prof. Ada Lovelace • 3 Credits • Fall",
      tags: ["Probabilistic Models"],
      status: "4 Seats Available",
      match: 8.5,
      action: "Enroll Now",
    },
  ];

  // ── Remedial Safety Net — live Udemy + Coursera feed ─────────────────────
  const [safetyNet, setSafetyNet]   = useState([]);
  const [safetyLoad, setSafetyLoad] = useState(true);
  const [safetyErr, setSafetyErr]   = useState(false);

  // Static fallback cards shown when the API is unreachable
  const STATIC_FALLBACK = [
    { title: "Deep Learning Specialization", meta: "Coursera • Stanford", badge: "TOP ALTERNATIVE", credit: "100% Pre-approved", link: "https://www.coursera.org/specializations/deep-learning" },
    { title: "PyTorch for Deep Learning",    meta: "Udemy • ZTM Academy",  badge: null,            credit: "Requires Petition", link: "https://www.udemy.com/course/pytorch-for-deep-learning/" },
  ];

  useEffect(() => {
    let mounted = true;
    api.courses.external({ limit: 6 })
      .then(data => {
        if (!mounted) return;
        setSafetyNet(data.courses || []);
      })
      .catch(() => {
        if (!mounted) return;
        setSafetyErr(true);
      })
      .finally(() => {
        if (mounted) setSafetyLoad(false);
      });
    return () => { mounted = false; };
  }, []);

  const PLATFORM_DOT = { Udemy: "#f5a623", Coursera: "#0056d2", edX: "#02262b" };

  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Elective Recommendation Engine</h2>
        <p className="muted">AI-driven course suggestions matched to your career goal.</p>
      </div>

      <div className="gridMain">
        {/* University Electives */}
        <Card className="cardPad">
          <div className="rowBetween">
            <div className="cardTitle">University Electives</div>
            <Chip tone="neutral">Career Goal: <b style={{ marginLeft: 6 }}>Data Scientist</b></Chip>
          </div>
          <div className="divider mt12" />

          <div className="stack mt12">
            {electives.map((e) => (
              <Card key={e.code} className="cardPad hoverLift" style={{ background: "rgba(255,255,255,0.92)" }}>
                <div className="rowBetween">
                  <div className="muted tiny">{e.code}</div>
                  <Chip tone="success">{e.match} Match</Chip>
                </div>

                <div className="cardTitle mt8">{e.title}</div>
                <div className="muted">{e.meta}</div>

                <div className="tagRow mt10">
                  {e.tags.map((t) => (
                    <Chip key={t} tone="neutral">{t}</Chip>
                  ))}
                </div>

                <div className="rowBetween mt16">
                  <Chip tone={e.danger ? "danger" : "success"}>{e.status}</Chip>
                  <Button variant={e.danger ? "outline" : "primary"}>{e.action}</Button>
                </div>
              </Card>
            ))}
          </div>
        </Card>

        {/* Remedial Safety Net — live external courses */}
        <Card className="cardPad">
          <div className="rowBetween">
            <div className="cardTitle">Remedial Safety Net</div>
            <Chip tone="info">Live</Chip>
          </div>
          <div className="muted mt8">
            If a core elective is full, choose a pre-approved alternative to stay on track.
          </div>

          <div className="stack mt16">
            {safetyLoad ? (
              // Shimmer skeletons
              [1, 2, 3].map(i => (
                <div key={i} style={{
                  height: "88px", borderRadius: "12px",
                  background: "linear-gradient(90deg, #f0f0f0 25%, #e8e8e8 50%, #f0f0f0 75%)",
                  backgroundSize: "200% 100%", animation: "shimmer 1.4s infinite"
                }} />
              ))
            ) : safetyErr || safetyNet.length === 0 ? (
              // Static fallback
              STATIC_FALLBACK.map((s) => (
                <Card key={s.title} className="cardPad hoverLift">
                  <div className="rowBetween">
                    <div>
                      <div className="cardTitle">{s.title}</div>
                      <div className="muted">{s.meta}</div>
                    </div>
                    {s.badge ? <Chip tone="success">{s.badge}</Chip> : null}
                  </div>
                  <div className="muted tiny mt10">CREDIT TRANSFER</div>
                  <div className="mt6"><b>{s.credit}</b></div>
                  <a href={s.link} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "none" }}>
                    <Button variant="outline" className="mt12">View Details</Button>
                  </a>
                </Card>
              ))
            ) : (
              // Live Udemy + Coursera cards
              safetyNet.map((course) => {
                const dot = PLATFORM_DOT[course.platform] || "#888";
                const desc = course.description
                  ? course.description.length > 80 ? course.description.slice(0, 80) + "…" : course.description
                  : "";
                return (
                  <Card key={course._id} className="cardPad hoverLift">
                    <div className="rowBetween">
                      <div style={{ flex: 1 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
                          <span style={{ width: "7px", height: "7px", borderRadius: "50%", background: dot, display: "inline-block", flexShrink: 0 }} />
                          <span className="muted tiny" style={{ fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.4px" }}>{course.platform}</span>
                        </div>
                        <div className="cardTitle" style={{ fontSize: "13px" }}>{course.title}</div>
                        {desc && <div className="muted" style={{ fontSize: "12px", marginTop: "2px" }}>{desc}</div>}
                      </div>
                      {course.rating > 0 && (
                        <Chip tone="success" style={{ flexShrink: 0, fontSize: "11px" }}>★ {course.rating.toFixed(1)}</Chip>
                      )}
                    </div>
                    <div className="muted tiny mt10">ENROLLMENT</div>
                    <div className="mt6 rowBetween">
                      <b style={{ fontSize: "12px" }}>External Credit • Requires Petition</b>
                      <a href={course.enrollmentLink} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "none" }}>
                        <Button variant="outline" style={{ fontSize: "11px", padding: "4px 10px" }}>View Course →</Button>
                      </a>
                    </div>
                  </Card>
                );
              })
            )}
          </div>
          <style>{`@keyframes shimmer { 0%{background-position:200% 0} 100%{background-position:-200% 0} }`}</style>
        </Card>
      </div>
    </>
  );
}


// ─── Available skill tags ─────────────────────────────────────────────────────
const ALL_TAGS = [
  "Lists", "Dictionaries", "Sorting", "String Manipulation",
  "Recursion", "Loops", "Functions", "List Comprehension",
  "Data Structures", "Object Oriented Programming",
];

// ─── Supported languages ──────────────────────────────────────────────────────
const LANGUAGES = [
  { id: "python",     label: "Python",     monacoLang: "python",     ext: "py"  },
  { id: "cpp",        label: "C++",        monacoLang: "cpp",        ext: "cpp" },
  { id: "java",       label: "Java",       monacoLang: "java",       ext: "java"},
  { id: "javascript", label: "JavaScript", monacoLang: "javascript", ext: "js"  },
  { id: "c",          label: "C",          monacoLang: "c",          ext: "c"   },
];

function StudentAssessment() {
  const [selectedTags,    setSelectedTags]    = useState(["Lists", "Dictionaries"]);
  const [language,        setLanguage]        = useState(LANGUAGES[0]);
  const [challenge,       setChallenge]       = useState(null);
  const [challengeToken,  setChallengeToken]  = useState(null);
  const [code,            setCode]            = useState("");
  const [result,          setResult]          = useState(null);
  const [showAnswer,      setShowAnswer]      = useState(false);
  const [loadingChallenge,setLoadingChallenge]= useState(false);
  const [loadingEval,     setLoadingEval]     = useState(false);
  const [error,           setError]           = useState(null);
  const editorRef = useRef(null);

  const toggleTag = (tag) =>
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );

  const resetAll = () => {
    setChallenge(null); setChallengeToken(null);
    setResult(null);    setCode("");
    setError(null);     setShowAnswer(false);
  };

  const switchLanguage = (lang) => {
    setLanguage(lang);
    resetAll();           // reset challenge so picker shows fresh
  };

  const fetchChallenge = async () => {
    if (selectedTags.length === 0) return;
    setLoadingChallenge(true);
    setError(null); setChallenge(null);
    setResult(null); setCode(""); setShowAnswer(false);
    try {
      const data = await api.assessment.generate(selectedTags, language.id);
      setChallenge(data);
      setChallengeToken(data._challengeToken);
      setCode(data.starter_code || "");
    } catch (err) {
      setError(err.message || "Failed to generate challenge.");
    } finally {
      setLoadingChallenge(false);
    }
  };

  const runEvaluation = async () => {
    if (!challengeToken || !code.trim()) return;
    setLoadingEval(true);
    setError(null); setResult(null); setShowAnswer(false);
    try {
      const data = await api.assessment.evaluate(challengeToken, code);
      setResult(data);
    } catch (err) {
      setError(err.message || "Evaluation failed.");
    } finally {
      setLoadingEval(false);
    }
  };

  // Disable copy / paste / cut inside the Monaco editor
  const handleEditorMount = (editor) => {
    editorRef.current = editor;
    const dom = editor.getDomNode();
    if (dom) {
      dom.addEventListener("paste",      (e) => e.preventDefault(), true);
      dom.addEventListener("copy",       (e) => e.preventDefault(), true);
      dom.addEventListener("cut",        (e) => e.preventDefault(), true);
      dom.addEventListener("contextmenu",(e) => e.preventDefault(), true);
    }
    editor.onKeyDown((e) => {
      // Block Ctrl/Cmd + C / V / X
      if ((e.ctrlKey || e.metaKey) && [33, 52, 54].includes(e.keyCode)) {
        e.preventDefault(); e.stopPropagation();
      }
    });
  };

  const scoreColor = (s) => s >= 80 ? "#16a34a" : s >= 50 ? "#d97706" : "#dc2626";
  const scoreBg    = (s) => s >= 80 ? "rgba(22,163,74,0.08)" : s >= 50 ? "rgba(217,119,6,0.08)" : "rgba(220,38,38,0.08)";

  const fileLabel = `solution.${language.ext}`;

  return (
    <>
      {/* ── Page header ─────────────────────────────────────────────────── */}
      <div className="pageHeader">
        <h2 className="h2">{challenge ? challenge.title : "Assessment Lab"}</h2>
        <p className="muted">
          {challenge
            ? challenge.subtitle
            : "Pick a language, choose skill tags, and get a personalised coding challenge."}
        </p>
      </div>

      {/* ── Language switcher ────────────────────────────────────────────── */}
      <div style={{ display: "flex", gap: "8px", marginBottom: "16px", flexWrap: "wrap" }}>
        {LANGUAGES.map((lang) => (
          <button
            key={lang.id}
            id={`lang-${lang.id}`}
            onClick={() => switchLanguage(lang)}
            style={{
              padding: "6px 18px",
              borderRadius: "20px",
              border: language.id === lang.id
                ? "1.5px solid #6366f1"
                : "1.5px solid rgba(0,0,0,0.12)",
              background: language.id === lang.id
                ? "rgba(99,102,241,0.12)"
                : "rgba(0,0,0,0.03)",
              color: language.id === lang.id ? "#4f46e5" : "#666",
              fontWeight: 700,
              fontSize: "12px",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            {lang.label}
          </button>
        ))}
      </div>

      {/* ── Tag picker (shown only before challenge is loaded) ───────────── */}
      {!challenge && (
        <Card className="cardPad" style={{ marginBottom: "16px" }}>
          <div className="cardTitle" style={{ marginBottom: "12px", display: "flex", alignItems: "center", gap: "6px" }}>
            <Sparkles size={16} style={{ color: "#6366f1" }} />
            Choose Skill Tags
          </div>
          <p className="muted" style={{ marginBottom: "14px", fontSize: "13px" }}>
            Select 1–4 tags. A short 4–5 line <strong>{language.label}</strong> challenge will be generated for you.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "16px" }}>
            {ALL_TAGS.map((tag) => (
              <button
                key={tag}
                id={`tag-${tag.replace(/\s+/g, "-").toLowerCase()}`}
                onClick={() => toggleTag(tag)}
                style={{
                  padding: "6px 14px", borderRadius: "20px",
                  border: selectedTags.includes(tag) ? "1.5px solid #6366f1" : "1.5px solid rgba(0,0,0,0.12)",
                  background: selectedTags.includes(tag) ? "rgba(99,102,241,0.1)" : "rgba(0,0,0,0.03)",
                  color: selectedTags.includes(tag) ? "#4f46e5" : "#555",
                  fontSize: "12px", fontWeight: 600, cursor: "pointer", transition: "all 0.15s ease",
                }}
              >
                {selectedTags.includes(tag) ? "✓ " : ""}{tag}
              </button>
            ))}
          </div>
          {error && (
            <div style={{ background: "rgba(220,38,38,0.08)", border: "1px solid rgba(220,38,38,0.2)", borderRadius: "8px", padding: "10px 14px", color: "#dc2626", fontSize: "13px", marginBottom: "12px" }}>
              ⚠ {error}
            </div>
          )}
          <Button
            id="btn-generate-challenge"
            onClick={fetchChallenge}
            disabled={loadingChallenge || selectedTags.length === 0}
            style={{ minWidth: "180px" }}
          >
            {loadingChallenge ? (
              <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ width: "12px", height: "12px", border: "2px solid #fff", borderTop: "2px solid transparent", borderRadius: "50%", animation: "spin 0.7s linear infinite", display: "inline-block" }} />
                Generating...
              </span>
            ) : (
              <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <Sparkles size={14} /> Generate Challenge
              </span>
            )}
          </Button>
        </Card>
      )}

      {/* ── Lab: task panel + editor ─────────────────────────────────────── */}
      {challenge && (
        <>
          {/* Top bar: tags + new challenge */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
              {(challenge.tags || selectedTags).map((t) => (
                <Chip key={t} tone="neutral">{t}</Chip>
              ))}
              {challenge.isDummy && (
                <Chip tone="neutral" style={{ background: "rgba(217,119,6,0.1)", color: "#d97706", border: "1px solid rgba(217,119,6,0.25)" }}>
                  Practice Challenge
                </Chip>
              )}
            </div>
            <Button id="btn-new-challenge" variant="ghost" onClick={resetAll} style={{ fontSize: "12px" }}>
              ← New Challenge
            </Button>
          </div>

          <div className="labGrid">
            {/* ── LEFT: Task details ── */}
            <Card className="cardPad">
              <div className="cardTitle">Task Details</div>
              <div className="muted mt10" style={{ whiteSpace: "pre-wrap", lineHeight: 1.65, fontSize: "13px" }}>
                {challenge.task_details}
              </div>

              <div className="muted tiny" style={{ marginTop: "14px" }}>INPUT EXAMPLE</div>
              <pre className="codeBlock">{JSON.stringify(challenge.input_example, null, 2)}</pre>

              <div className="muted tiny" style={{ marginTop: "14px" }}>FUNCTION SIGNATURE</div>
              <pre className="codeBlock" style={{ background: "rgba(99,102,241,0.06)", borderColor: "rgba(99,102,241,0.18)", color: "#4f46e5" }}>
                {challenge.function_signature}
              </pre>

              {/* ── Result block ── */}
              {result && (
                <div style={{ marginTop: "16px" }}>
                  <div style={{
                    background: result.score != null ? scoreBg(result.score) : "rgba(217,119,6,0.08)",
                    border: `1px solid ${result.score != null ? scoreColor(result.score) : "#d97706"}22`,
                    borderRadius: "12px", padding: "14px 16px",
                  }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
                      <span style={{ fontWeight: 700, fontSize: "15px", color: result.score != null ? scoreColor(result.score) : "#d97706" }}>
                        {result.success ? "✓ Passed" : "✗ Needs Review"}
                        {result.score != null ? ` — ${result.score}/100` : ""}
                      </span>
                      <div style={{ display: "flex", gap: "6px" }}>
                        {(result.skill_score_updates || []).map((s) => (
                          <Chip key={s.tag} tone={s.adjustment >= 0.7 ? "success" : "neutral"} style={{ fontSize: "10px" }}>
                            {s.tag}: {Math.round(s.adjustment * 100)}%
                          </Chip>
                        ))}
                      </div>
                    </div>
                    <p style={{ fontSize: "13px", color: "#444", lineHeight: 1.55, margin: 0 }}>{result.feedback}</p>
                  </div>

                  {/* ── Model Answer reveal ── */}
                  {result.model_answer && (
                    <div style={{ marginTop: "10px" }}>
                      <button
                        id="btn-show-answer"
                        onClick={() => setShowAnswer((v) => !v)}
                        style={{
                          background: "none", border: "1px solid rgba(99,102,241,0.3)",
                          borderRadius: "8px", padding: "6px 14px", cursor: "pointer",
                          color: "#6366f1", fontSize: "12px", fontWeight: 600,
                          display: "flex", alignItems: "center", gap: "6px",
                          transition: "all 0.15s ease",
                        }}
                      >
                        {showAnswer ? "▲ Hide Model Answer" : "▼ View Model Answer"}
                      </button>
                      {showAnswer && (
                        <pre className="codeBlock" style={{
                          marginTop: "8px", background: "#0d1117",
                          color: "#c9d1d9", borderColor: "rgba(99,102,241,0.2)",
                          fontSize: "12px", maxHeight: "260px", overflow: "auto",
                        }}>
                          {result.model_answer}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              )}

              {error && challenge && (
                <div style={{ marginTop: "12px", background: "rgba(220,38,38,0.07)", border: "1px solid rgba(220,38,38,0.18)", borderRadius: "8px", padding: "10px 14px", color: "#dc2626", fontSize: "13px" }}>
                  ⚠ {error}
                </div>
              )}
            </Card>

            {/* ── RIGHT: Code editor ── */}
            <Card className="editorCard">
              <div className="editorTop">
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <div className="muted tiny">{fileLabel}</div>
                  <div style={{ fontSize: "10px", color: "#999", background: "rgba(0,0,0,0.06)", borderRadius: "4px", padding: "2px 7px" }}>
                    ⛔ Paste disabled
                  </div>
                </div>
                <Button
                  id="btn-run-code"
                  onClick={runEvaluation}
                  disabled={loadingEval || !code.trim()}
                >
                  {loadingEval ? (
                    <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span style={{ width: "12px", height: "12px", border: "2px solid #fff", borderTop: "2px solid transparent", borderRadius: "50%", animation: "spin 0.7s linear infinite", display: "inline-block" }} />
                      Grading...
                    </span>
                  ) : "▶ Run"}
                </Button>
              </div>

              <div className="editorBody">
                <Editor
                  height="100%"
                  language={language.monacoLang}
                  theme="vs-dark"
                  value={code}
                  onChange={(v) => setCode(v ?? "")}
                  onMount={handleEditorMount}
                  options={{
                    minimap: { enabled: false },
                    fontSize: 13,
                    wordWrap: "on",
                    automaticLayout: true,
                    contextmenu: false,         // disable right-click menu
                    copyWithSyntaxHighlighting: false,
                  }}
                />
              </div>

              <div className="editorConsole">
                <div className="muted tiny">OUTPUT CONSOLE</div>
                <pre className="consoleText">
                  {loadingEval
                    ? "⏳ Evaluating your code...\nPlease wait..."
                    : result
                    ? result.console_output
                    : "Ready for execution...\nRun to see output here."}
                </pre>
              </div>
            </Card>
          </div>
        </>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </>
  );
}



function StudentChat() {
  const [open, setOpen] = useState(true);
  const [text, setText] = useState("");

  const send = () => setText("");

  return (
    <>
      <div className="fab">
        <button className="fabBtn" onClick={() => setOpen((v) => !v)} aria-label="Chat">
          <MessageSquare size={18} />
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            className="chatDock"
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.98 }}
            transition={{ duration: 0.2 }}
          >
            <Card className="chatCard">
              <div className="chatTop">
                <div className="chatTitle">NexAI Guide</div>
                <button className="chatClose" onClick={() => setOpen(false)} aria-label="Close">×</button>
              </div>

              <div className="chatBody">
                <div className="chatBubble">
                  Want a project idea to improve your SQL skills in 2 days?
                </div>
              </div>

              <div className="chatInputRow">
                <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask about your career path..." />
                <Button className="iconOnly" onClick={send} aria-label="Send">
                  <Send size={16} />
                </Button>
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function StudentProfile() {
  const [academicDetails, setAcademicDetails] = useState({
    university: "",
    major: "",
    gpa: ""
  });
  const [skills, setSkills] = useState([]);
  const [newSkill, setNewSkill] = useState("");
  const [rawInputText, setRawInputText] = useState("");
  const [interests, setInterests] = useState([]);
  const [parsedCourses, setParsedCourses] = useState([]);
  const [transcriptFile, setTranscriptFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [skillSuggestions, setSkillSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [originalUniversity, setOriginalUniversity] = useState("");

  const fileInputRef = useRef(null);

  useEffect(() => {
    async function loadProfile() {
      try {
        const data = await api.profile.get();
        if (data) {
          const uni = data.academicDetails?.university || "";
          setAcademicDetails({
            university: uni,
            major: data.academicDetails?.major || "",
            gpa: data.academicDetails?.gpa !== undefined ? data.academicDetails.gpa : ""
          });
          setOriginalUniversity(uni);
          setSkills(data.skills || []);
          setRawInputText(data.rawInputText || "");
          setInterests(data.interests || []);
          setParsedCourses(data.parsedCourses || []);
        }
      } catch (err) {
        console.error(err);
        setMessage({ text: "Failed to load profile details.", type: "error" });
      } finally {
        setLoading(false);
      }
    }
    loadProfile();
  }, []);

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const isAcceptedType = (file) => {
    return file.type === "application/pdf" || file.type.startsWith("image/");
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (isAcceptedType(file)) {
        setTranscriptFile(file);
        setMessage(null);
      } else {
        setMessage({ text: "Please upload a valid PDF or Image transcript file.", type: "error" });
      }
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (isAcceptedType(file)) {
        setTranscriptFile(file);
        setMessage(null);
      } else {
        setMessage({ text: "Please upload a valid PDF or Image transcript file.", type: "error" });
      }
    }
  };

  const handleSkillInputChange = async (val) => {
    setNewSkill(val);
    if (val.trim()) {
      try {
        const suggestions = await api.profile.suggestSkills(val);
        setSkillSuggestions(suggestions || []);
        setShowSuggestions(true);
      } catch (err) {
        console.error("Failed to fetch suggestions:", err);
      }
    } else {
      setSkillSuggestions([]);
      setShowSuggestions(false);
    }
  };

  const handleAddSkill = (e) => {
    e.preventDefault();
    const skill = newSkill.trim();
    if (skill && !skills.includes(skill)) {
      setSkills([...skills, skill]);
      setNewSkill("");
    }
  };

  const handleRemoveSkill = (skillToRemove) => {
    setSkills(skills.filter((s) => s !== skillToRemove));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setUploadProgress(15);

    try {
      const gpaNum = parseFloat(academicDetails.gpa);
      const formData = new FormData();
      formData.append("academicDetails", JSON.stringify({
        ...academicDetails,
        gpa: isNaN(gpaNum) ? 0 : gpaNum
      }));
      formData.append("skills", JSON.stringify(skills));
      formData.append("rawInputText", rawInputText);

      if (transcriptFile) {
        formData.append("transcript", transcriptFile);
      }

      setUploadProgress(45);
      const data = await api.profile.update(formData);
      setUploadProgress(85);

      if (data) {
        setInterests(data.interests || []);
        setParsedCourses(data.parsedCourses || []);
        if (data.academicDetails?.university) {
          setOriginalUniversity(data.academicDetails.university);
        }
        setMessage({ text: "Profile updated successfully! Transcript parsed and interests re-extracted.", type: "success" });
      }
      setUploadProgress(100);
    } catch (err) {
      console.error(err);
      setMessage({ text: err.message || "Failed to update profile.", type: "error" });
      setUploadProgress(0);
    } finally {
      setSaving(false);
      setTimeout(() => setUploadProgress(0), 1200);
    }
  };

  if (loading) {
    return (
      <div className="flexCenter" style={{ padding: "40px 0" }}>
        <div className="muted">Loading profile details...</div>
      </div>
    );
  }

  return (
    <div className="profileContainer mt16">
      <div className="pageHeader">
        <h2 className="h2">Profile Management</h2>
        <p className="muted">Enter details, upload a PDF transcript, and update your career interests dynamically.</p>
      </div>

      {message && (
        <div style={{
          background: message.type === "success" ? "rgba(34, 197, 94, 0.1)" : "rgba(239, 68, 68, 0.1)",
          border: message.type === "success" ? "1px solid rgba(34, 197, 94, 0.2)" : "1px solid rgba(239, 68, 68, 0.2)",
          color: message.type === "success" ? "#22c55e" : "#ef4444",
          padding: "12px 16px",
          borderRadius: "8px",
          fontSize: "14px",
          marginBottom: "20px",
          fontWeight: "500"
        }}>
          {message.type === "success" ? "✔" : "⚠"} {message.text}
        </div>
      )}

      {uploadProgress > 0 && (
        <div style={{
          width: "100%",
          background: "rgba(15, 23, 42, 0.05)",
          borderRadius: "4px",
          height: "4px",
          marginBottom: "20px",
          overflow: "hidden"
        }}>
          <div style={{
            width: `${uploadProgress}%`,
            background: "#2563eb",
            height: "100%",
            transition: "width 0.3s ease"
          }} />
        </div>
      )}

      <div className="gridMain mt16">
        {/* LEFT COLUMN: Profile Form */}
        <Card className="cardPad">
          <form onSubmit={handleSubmit} className="stack">
            <h3 className="cardTitle">Academic Details</h3>
            
            <div className="formGroup mt12">
              <label className="label">University / Institution</label>
              <Input
                value={academicDetails.university}
                onChange={(e) => setAcademicDetails({ ...academicDetails, university: e.target.value })}
                placeholder="FAST-NUCES"
                required
                disabled={!!originalUniversity}
              />
            </div>

            <div className="formGroup mt12">
              <label className="label">Major / Field of Study</label>
              <Input
                value={academicDetails.major}
                onChange={(e) => setAcademicDetails({ ...academicDetails, major: e.target.value })}
                placeholder="Computer Science"
                required
              />
            </div>

            <div className="formGroup mt12">
              <label className="label">Current Cumulative GPA (CGPA)</label>
              <Input
                type="number"
                step="0.01"
                min="0"
                max="4"
                value={academicDetails.gpa}
                onChange={(e) => setAcademicDetails({ ...academicDetails, gpa: e.target.value })}
                placeholder="3.85"
                required
              />
            </div>

            {/* Drag & Drop Upload Transcript */}
            <div className="formGroup mt16">
              <label className="label">Academic Transcript (PDF or Image)</label>
              <div 
                className={`uploadZone ${dragActive ? "uploadZoneActive" : ""} ${transcriptFile ? "uploadZoneHasFile" : ""}`}
                onDragEnter={handleDrag}
                onDragOver={handleDrag}
                onDragLeave={handleDrag}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current.click()}
                style={{
                  border: dragActive ? "2px dashed #2563eb" : "2px dashed rgba(15, 23, 42, 0.15)",
                  borderRadius: "12px",
                  padding: "28px 20px",
                  textAlign: "center",
                  background: dragActive ? "rgba(37, 99, 235, 0.04)" : transcriptFile ? "rgba(34, 197, 94, 0.02)" : "rgba(255, 255, 255, 0.4)",
                  cursor: "pointer",
                  transition: "all 0.2s ease-in-out",
                  marginTop: "8px"
                }}
              >
                <input 
                  type="file"
                  ref={fileInputRef}
                  style={{ display: "none" }}
                  onChange={handleFileChange}
                  accept="application/pdf, image/png, image/jpeg, image/jpg"
                />
                
                {transcriptFile ? (
                  transcriptFile.type.startsWith("image/") ? (
                    <Image size={32} style={{ color: "#16a34a", margin: "0 auto 10px" }} />
                  ) : (
                    <FileText size={32} style={{ color: "#16a34a", margin: "0 auto 10px" }} />
                  )
                ) : (
                  <Upload size={32} style={{ color: dragActive ? "#2563eb" : "#64748b", margin: "0 auto 10px" }} />
                )}
                
                {transcriptFile ? (
                  <div>
                    <div style={{ fontSize: "14px", fontWeight: "600", color: "#16a34a" }}>
                      {transcriptFile.name}
                    </div>
                    <div style={{ fontSize: "12px", color: "#64748b", marginTop: "4px" }}>
                      {(transcriptFile.size / 1024).toFixed(1)} KB • Click or drag to replace
                    </div>
                  </div>
                ) : (
                  <div>
                    <div style={{ fontSize: "14px", fontWeight: "600", color: "#0f172a" }}>
                      Drag & drop your academic transcript PDF or image here
                    </div>
                    <div style={{ fontSize: "12px", color: "#64748b", marginTop: "4px" }}>
                      or click to browse from files (PDF, PNG, JPG up to 5MB)
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="divider mt16" />

            <h3 className="cardTitle mt16">Technical Skills</h3>
            <div className="muted tiny">Add skills you are proficient in. Press enter to add.</div>
            
            <div className="row mt10" style={{ display: "flex", width: "100%" }}>
              <div style={{ flex: 1, position: "relative" }}>
                <Input
                  value={newSkill}
                  onChange={(e) => handleSkillInputChange(e.target.value)}
                  onFocus={() => {
                    if (newSkill.trim()) setShowSuggestions(true);
                  }}
                  onBlur={() => {
                    // Delay to allow clicking on the suggestions dropdown items
                    setTimeout(() => setShowSuggestions(false), 200);
                  }}
                  placeholder="e.g. React, SQL, Python"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddSkill(e);
                    }
                  }}
                />

                {showSuggestions && skillSuggestions.length > 0 && (
                  <div style={{
                    position: "absolute",
                    top: "100%",
                    left: 0,
                    right: 0,
                    zIndex: 50,
                    background: "rgba(255, 255, 255, 0.98)",
                    backdropFilter: "blur(8px)",
                    border: "1px solid rgba(15, 23, 42, 0.1)",
                    borderRadius: "8px",
                    boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -4px rgba(0, 0, 0, 0.1)",
                    marginTop: "4px",
                    maxHeight: "220px",
                    overflowY: "auto",
                    padding: "6px"
                  }}>
                    <div style={{
                      fontSize: "11px",
                      fontWeight: "600",
                      color: "#64748b",
                      padding: "4px 8px",
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                      borderBottom: "1px solid rgba(15, 23, 42, 0.05)",
                      marginBottom: "4px"
                    }}>
                      ✨ AI Skill Recommendations
                    </div>
                    {skillSuggestions.map((suggestion) => (
                      <div
                        key={suggestion}
                        onClick={() => {
                          if (!skills.includes(suggestion)) {
                            setSkills([...skills, suggestion]);
                          }
                          setNewSkill("");
                          setSkillSuggestions([]);
                          setShowSuggestions(false);
                        }}
                        style={{
                          padding: "8px 12px",
                          fontSize: "13px",
                          fontWeight: "500",
                          color: "#0f172a",
                          borderRadius: "6px",
                          cursor: "pointer",
                          transition: "background-color 0.15s ease",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center"
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = "rgba(37, 99, 235, 0.06)"}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = "transparent"}
                      >
                        <span>{suggestion}</span>
                        <span style={{ fontSize: "11px", color: "#2563eb", background: "rgba(37, 99, 235, 0.08)", padding: "2px 6px", borderRadius: "10px" }}>
                          + Add
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <Button type="button" onClick={handleAddSkill} style={{ marginLeft: "8px" }}>
                <Plus size={18} />
              </Button>
            </div>

            <div className="tagRow mt12" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              {skills.length === 0 ? (
                <div className="muted tiny">No skills added yet.</div>
              ) : (
                skills.map((skill) => (
                  <Chip key={skill} tone="success" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    {skill}
                    <button
                      type="button"
                      onClick={() => handleRemoveSkill(skill)}
                      style={{
                        background: "transparent",
                        border: "none",
                        color: "inherit",
                        cursor: "pointer",
                        fontWeight: "bold",
                        fontSize: "12px",
                        padding: "0 2px",
                        lineHeight: 1
                      }}
                    >
                      ×
                    </button>
                  </Chip>
                ))
              )}
            </div>

            <div className="divider mt16" />

            <h3 className="cardTitle mt16">Bio & Career Interests</h3>
            <div className="muted tiny">Describe what career areas, technologies, and project styles you are excited about. NexAI will process this text to extract interest tags.</div>
            
            <div className="formGroup mt12">
              <textarea
                value={rawInputText}
                onChange={(e) => setRawInputText(e.target.value)}
                placeholder="I want to learn machine learning and web development. I am passionate about Python, Node.js and building full-stack applications..."
                rows={5}
                style={{
                  width: "100%",
                  padding: "12px",
                  borderRadius: "8px",
                  border: "1px solid rgba(15, 23, 42, 0.15)",
                  background: "rgba(255, 255, 255, 0.8)",
                  fontSize: "14px",
                  fontFamily: "inherit",
                  resize: "vertical"
                }}
                required
              />
            </div>

            <Button className="btnWide mt16" type="submit" disabled={saving}>
              {saving ? "Processing Profile..." : "Save Profile & Analyze"}
            </Button>
          </form>
        </Card>

        {/* RIGHT COLUMN: AI Extract / Info Panel */}
        <div className="stack">
          <Card className="cardPad" style={{ background: "linear-gradient(135deg, rgba(37, 99, 235, 0.05) 0%, rgba(34, 197, 94, 0.05) 100%)" }}>
            <div className="rowBetween">
              <h3 className="cardTitle" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <Sparkles size={18} style={{ color: "#2563eb" }} />
                NexAI Interest Profile
              </h3>
              <Chip tone="info">Live Extraction</Chip>
            </div>
            
            <p className="muted mt10">
              Below are the keywords extracted from your bio. These interest tags are used by the recommendation engine to propose relevant electives and certification tracks.
            </p>

            <div className="divider mt12" />

            <div className="interestsContainer mt16">
              <div className="muted tiny uppercase">EXTRACTED INTEREST TAGS</div>
              <div className="tagRow mt10" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                {interests.length === 0 ? (
                  <div className="muted mt8" style={{ fontSize: "13px" }}>
                    Your extracted interests will appear here after saving your bio. Write a detailed bio describing your passions!
                  </div>
                ) : (
                  interests.map((interest) => (
                    <Chip key={interest} tone="info" style={{ display: "inline-flex", alignItems: "center", gap: "4px", textTransform: "capitalize" }}>
                      <Award size={12} />
                      {interest}
                    </Chip>
                  ))
                )}
              </div>
            </div>
          </Card>

          {/* Parsed courses list */}
          {parsedCourses.length > 0 && (
            <Card className="cardPad mt16" style={{ background: "rgba(255, 255, 255, 0.95)" }}>
              <div className="rowBetween">
                <h3 className="cardTitle" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <FileText size={18} style={{ color: "#16a34a" }} />
                  Verified Transcript Courses
                </h3>
                <Chip tone="success">Active</Chip>
              </div>
               <p className="muted mt8">
                The following core CS courses were detected in your transcript:
              </p>
              <div className="stack mt12" style={{ gap: "8px" }}>
                {parsedCourses.map((course) => {
                  const courseName = typeof course === "string" ? course : course.name;
                  const courseGrade = typeof course === "object" && course ? course.grade : null;
                  const courseCode = typeof course === "object" && course ? course.courseCode : null;
                  const isLab = /\b(lab|laboratory)\b/i.test(courseName);
                  return (
                    <div 
                      key={courseCode || courseName} 
                      className="action" 
                      style={{
                        background: isLab ? "rgba(99, 102, 241, 0.04)" : "rgba(34, 197, 94, 0.04)",
                        border: `1px solid ${isLab ? "rgba(99, 102, 241, 0.2)" : "rgba(34, 197, 94, 0.15)"}`,
                        padding: "8px 12px",
                        borderRadius: "8px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        fontSize: "13px",
                        fontWeight: "500",
                        color: isLab ? "#4f46e5" : "#15803d"
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", textTransform: "capitalize" }}>
                        <span 
                          style={{
                            width: "6px",
                            height: "6px",
                            borderRadius: "50%",
                            background: isLab ? "#6366f1" : "#16a34a"
                          }} 
                        />
                        {courseName}
                        {isLab && (
                          <span style={{ fontSize: "10px", background: "rgba(99,102,241,0.12)", color: "#4f46e5", borderRadius: "4px", padding: "1px 5px", fontWeight: 600 }}>LAB</span>
                        )}
                      </div>
                      {courseGrade && (
                        <Chip tone={isLab ? "default" : "success"} style={{ fontWeight: "600", padding: "2px 8px", fontSize: "11px", marginLeft: "8px" }}>
                          Grade: {courseGrade}
                        </Chip>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          <Card className="cardPad mt16">
            <h3 className="cardTitle">How it works</h3>
            <ul className="muted mt8" style={{ listStyleType: "disc", paddingLeft: "20px", fontSize: "13px", lineHeight: "1.6" }}>
              <li>Your text bio is tokenized and processed in the backend.</li>
              <li>Your uploaded transcript is parsed securely to identify completed CS core courses.</li>
              <li>Courses completed with passing grades (C or higher) are automatically tagged.</li>
              <li>Recommendations dynamically update according to your latest profile tags.</li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}