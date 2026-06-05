import React, { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, FlaskConical, LayoutDashboard, MessageSquare, Send } from "lucide-react";
import { Button, Card, Chip, Input, Page, ProgressRing, Shell } from "../ui";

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
      title="Career GPS"
      navItems={navItems}
      rightPane={current === "dashboard" ? rightPane : null}
    >
      <Page>
        {current === "dashboard" && <StudentDashboard />}
        {current === "electives" && <StudentElectives />}
        {current === "assessment" && <StudentAssessment />}

        {/* tiny footer nav to feel like a real app */}
        <div className="miniNav mt16">
          <Button variant="ghost" onClick={() => navigate("/student/dashboard")}>Dashboard</Button>
          <Button variant="ghost" onClick={() => navigate("/student/electives")}>Electives</Button>
          <Button variant="ghost" onClick={() => navigate("/student/assessment")}>Assessment</Button>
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

  const safety = [
    { title: "Deep Learning Specialization", meta: "Coursera • Stanford", badge: "TOP ALTERNATIVE", credit: "100% Pre-approved" },
    { title: "PyTorch for Deep Learning", meta: "Udemy • ZTM Academy", credit: "Requires Petition" },
  ];

  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Elective Recommendation Engine</h2>
        <p className="muted">AI-driven course suggestions matched to your career goal.</p>
      </div>

      <div className="gridMain">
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

        <Card className="cardPad">
          <div className="rowBetween">
            <div className="cardTitle">Remedial Safety Net</div>
            <Chip tone="info">AI</Chip>
          </div>
          <div className="muted mt8">
            If a core elective is full, choose a pre-approved alternative to stay on track.
          </div>

          <div className="stack mt16">
            {safety.map((s) => (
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
                <Button variant="outline" className="mt12">View Details</Button>
              </Card>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}

function StudentAssessment() {
  const task = {
    title: "Python Data Structures",
    subtitle: "Implement a custom sorting algorithm using dictionaries.",
    desc:
      "You are provided with a list of dictionaries representing student records.\n\nWrite a function sort_students(records) that sorts the list primarily by grade in descending order. If two students have the same grade, tie-break by attendance_score in descending order.",
    starter: `def sort_students(records):
    """
    Sort by grade (desc), then attendance_score (desc).
    """
    pass  # Write your implementation here
`,
    inputExample: [
      { name: "Alice", grade: 85, attendance_score: 90 },
      { name: "Bob", grade: 92, attendance_score: 88 },
      { name: "Charlie", grade: 85, attendance_score: 95 },
    ],
  };

  const [code, setCode] = useState(task.starter);
  const [out, setOut] = useState("Ready for execution...\nRun tests to see output here.");

  const run = async () => {
    setOut("Running...\n\n✔ Basic checks passed (mock).\n✔ Hook to backend evaluator later.");
  };

  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">{task.title}</h2>
        <p className="muted">{task.subtitle}</p>
      </div>

      <div className="labGrid">
        <Card className="cardPad">
          <div className="cardTitle">Task Details</div>
          <div className="muted mt10" style={{ whiteSpace: "pre-wrap" }}>{task.desc}</div>

          <div className="muted tiny mt16">INPUT EXAMPLE</div>
          <pre className="codeBlock">{JSON.stringify(task.inputExample, null, 2)}</pre>

          <div className="tagRow mt10">
            <Chip tone="neutral">Dictionaries</Chip>
            <Chip tone="neutral">Sorting</Chip>
          </div>
        </Card>

        <Card className="editorCard">
          <div className="editorTop">
            <div className="muted tiny">solution.py</div>
            <Button onClick={run}>Run</Button>
          </div>

          <div className="editorBody">
            <Editor
              height="100%"
              defaultLanguage="python"
              theme="vs-dark"
              value={code}
              onChange={(v) => setCode(v ?? "")}
              options={{ minimap: { enabled: false }, fontSize: 13, wordWrap: "on", automaticLayout: true }}
            />
          </div>

          <div className="editorConsole">
            <div className="muted tiny">OUTPUT CONSOLE</div>
            <pre className="consoleText">{out}</pre>
          </div>
        </Card>
      </div>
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