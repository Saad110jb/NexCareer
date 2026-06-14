import React, { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, CalendarDays, Users, X } from "lucide-react";
import { Button, Card, Chip, Page, Shell } from "../ui";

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
ChartJS.register(RadialLinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

export default function Counselor() {
  const { view } = useParams();
  const current = view || "monitoring";

  const navItems = useMemo(
    () => [
      { to: "/counselor/monitoring", label: "Student Monitoring", icon: <Users size={18} /> },
      { to: "/counselor/logs", label: "Mentorship Logs", icon: <BookOpen size={18} /> },
      { to: "/counselor/scheduling", label: "Scheduling", icon: <CalendarDays size={18} /> },
    ],
    []
  );

  return (
    <Shell accent="green" brandSub="Counselor" title="Counselor Portal" navItems={navItems}>
      <Page>
        {current === "monitoring" && <CounselorMonitoring />}
        {current === "logs" && <CounselorLogs />}
        {current === "scheduling" && <CounselorScheduling />}
      </Page>
    </Shell>
  );
}

function CounselorMonitoring() {
  const alerts = [
    {
      id: "a1",
      name: "Marcus Vance",
      studentId: "882-104-CS",
      badge: "At-Risk",
      alert: "Severe credit deficit for stated 'Computer Science' major track. Missing foundational Math 201 prerequisite.",
      alignment: 42,
    },
    {
      id: "a2",
      name: "Sarah Jenkins",
      studentId: "401-992-BIO",
      badge: "Flagged",
      alert: "Extracurricular activities logged do not align with Pre-Med narrative. High risk of weak application portfolio.",
      alignment: 58,
    },
    {
      id: "a3",
      name: "David Chen",
      studentId: "112-405-UND",
      badge: "Notice",
      alert: "Student has not logged in to goals in over 45 days. Alignment score decaying.",
      alignment: 64,
    },
  ];

  const cohort = [
    { name: "Liam Patel", studentId: "449-210-B", major: "Architecture", alignment: 94, status: "Aligned", tone: "success", recent: "Portfolio Update", when: "2 hours ago" },
    { name: "Marcus Vance", studentId: "882-104-CS", major: "Computer Sci.", alignment: 42, status: "At-Risk", tone: "danger", recent: "Dropped Course", when: "1 day ago" },
    { name: "Emma Kwan", studentId: "331-009-U", major: "Undeclared", alignment: 78, status: "Exploring", tone: "neutral", recent: "Completed Assmt.", when: "3 days ago" },
    { name: "James Wilson", studentId: "902-334-E", major: "Economics", alignment: 88, status: "Aligned", tone: "success", recent: "Internship App", when: "4 days ago" },
  ];

  const [drawer, setDrawer] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");

  const filteredCohort = cohort.filter((s) => {
    const q = searchQuery.toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      s.studentId.toLowerCase().includes(q) ||
      s.major.toLowerCase().includes(q)
    );
  });

  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Student Progress Monitor</h2>
        <p className="muted">Review priority alerts quickly to mitigate academic risk.</p>
      </div>

      <div className="sectionTitle">⚠ Priority Action: Misalignment Alerts</div>

      <div className="grid3 mt12">
        {alerts.map((a, i) => (
          <motion.div
            key={a.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06, duration: 0.3 }}
          >
            <Card className="cardPad hoverLift">
              <div className="rowBetween">
                <div>
                  <div className="cardTitle">{a.name}</div>
                  <div className="muted tiny">ID: {a.studentId}</div>
                </div>
                <Chip tone="danger">{a.badge}</Chip>
              </div>

              <div className="notice mt12"><b>Alert:</b> {a.alert}</div>

              <div className="rowBetween mt16">
                <Button variant="outline" onClick={() => setDrawer(a)}>Review File</Button>
                <Button className="btn-dark" onClick={() => setDrawer(a)}>Schedule Mtg</Button>
              </div>
            </Card>
          </motion.div>
        ))}
      </div>

      <Card className="cardPad mt16">
        <div className="rowBetween">
          <div>
            <div className="cardTitle">Active Cohort Monitoring</div>
            <div className="muted">Showing {cohort.length} students in your advising roster.</div>
          </div>
          <div className="tableTools">
            <input 
              className="tableSearch" 
              placeholder="Name, ID, or Major..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={(e) => e.target.select()}
              maxLength={100}
            />
            <Button variant="outline">Filter</Button>
          </div>
        </div>

        <div className="table mt16">
          <div className="tr th">
            <div>Student</div><div>Tracked Major</div><div>Alignment</div><div>Recent Activity</div><div>Status</div><div>Actions</div>
          </div>

          {filteredCohort.length === 0 ? (
            <div className="tr row"><div className="muted" style={{ padding: "12px 0" }}>No students found matching your search.</div></div>
          ) : (
            filteredCohort.map((s) => (
              <button key={s.studentId} className="tr row" onClick={() => setDrawer(s)} type="button">
              <div>
                <div className="b">{s.name}</div>
                <div className="muted tiny">{s.studentId}</div>
              </div>
              <div>{s.major}</div>
              <div className="score">
                <div className="scoreNum">{s.alignment}%</div>
                <div className="scoreBar"><div className="scoreFill" style={{ width: `${s.alignment}%` }} /></div>
              </div>
              <div>
                <div className="b">{s.recent}</div>
                <div className="muted tiny">{s.when}</div>
              </div>
              <div><Chip tone={s.tone}>{s.status}</Chip></div>
              <div className="muted">⋮</div>
            </button>
            ))
          )}
        </div>
      </Card>

      <StudentDrawer open={!!drawer} student={drawer} onClose={() => setDrawer(null)} />
    </>
  );
}

function StudentDrawer({ open, student, onClose }) {
  const data = {
    labels: ["Algorithms", "React/UI", "Databases", "Soft Skills", "DevOps", "System Design"],
    datasets: [
      {
        label: "Skill Alignment",
        data: [72, 84, 70, 66, 62, 74],
        borderColor: "rgba(34,197,94,1)",
        backgroundColor: "rgba(34,197,94,0.16)",
        borderWidth: 2,
      },
    ],
  };
  const options = {
    plugins: { legend: { display: false } },
    scales: { r: { suggestedMax: 100, ticks: { display: false } } },
  };

  return (
    <AnimatePresence>
      {open && student && (
        <>
          <motion.div className="drawerOverlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside
            className="drawer"
            initial={{ x: 520, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 520, opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
          >
            <div className="rowBetween">
              <div>
                <div className="drawerName">{student.name}</div>
                <div className="muted">B.S. Computer Science • Junior</div>
              </div>
              <button className="iconBtn" onClick={onClose} aria-label="Close"><X size={18} /></button>
            </div>

            <div className="drawerStats mt16">
              <Card className="cardPad">
                <div className="muted tiny">CURRENT CGPA</div>
                <div className="statBig">3.84 <span className="muted">/ 4.0</span></div>
              </Card>
              <Card className="cardPad">
                <div className="muted tiny">CREDITS</div>
                <div className="statBig">86 <span className="muted">Earned</span></div>
              </Card>
              <Card className="cardPad" style={{ background: "rgba(34,197,94,0.10)" }}>
                <div className="muted tiny">STATUS</div>
                <Chip tone="success">Aligned</Chip>
              </Card>
            </div>

            <Card className="cardPad mt16" style={{ background: "rgba(37,99,235,0.10)" }}>
              <div className="rowBetween">
                <div className="cardTitle">Predicted Career Path</div>
                <Chip tone="info">88% Match</Chip>
              </div>
              <div className="mt12">
                <div className="b">Full Stack Engineer</div>
                <div className="muted">Recommended focus: Backend architecture</div>
              </div>
            </Card>

            <Card className="cardPad mt16">
              <div className="cardTitle">Skill Alignment Matrix</div>
              <div className="chartWrap" style={{ height: 260 }}>
                <Radar data={data} options={options} />
              </div>
            </Card>

            <Card className="cardPad mt16">
              <div className="cardTitle">Mentorship Logs</div>
              <div className="muted mt8">Write notes (mock). Wire to API later.</div>
              <div 
                className="rte mt12" 
                contentEditable 
                suppressContentEditableWarning
                onFocus={(e) => {
                  const range = document.createRange();
                  range.selectNodeContents(e.target);
                  const sel = window.getSelection();
                  sel.removeAllRanges();
                  sel.addRange(range);
                }}
              >
                Add mentorship notes here...
              </div>
              <div className="rowBetween mt12">
                <Button variant="outline">Cancel</Button>
                <Button>Save Profile Log</Button>
              </div>
            </Card>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

function CounselorLogs() {
  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Mentorship Logs</h2>
        <p className="muted">Write and save mentorship notes (mock UI).</p>
      </div>

      <Card className="cardPad">
        <div className="cardTitle">Log Editor</div>
        <div 
          className="rte mt12" 
          contentEditable 
          suppressContentEditableWarning
          onFocus={(e) => {
            const range = document.createRange();
            range.selectNodeContents(e.target);
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
          }}
        >
          Today we discussed roadmap alignment and next actions...
        </div>
        <div className="rowBetween mt12">
          <Button variant="outline">Cancel</Button>
          <Button>Save</Button>
        </div>
      </Card>
    </>
  );
}

function CounselorScheduling() {
  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Scheduling</h2>
        <p className="muted">Mock calendar UI; connect to real slots later.</p>
      </div>

      <Card className="cardPad">
        <div className="cardTitle">Schedule Session</div>
        <div className="muted mt8">Select an available time and send confirmation.</div>
        <div className="mt16">
          <Chip tone="neutral">Selected: <b style={{ marginLeft: 6 }}>Oct 9, 2:00 PM</b></Chip>
        </div>
        <Button className="mt16">Confirm Session</Button>
      </Card>
    </>
  );
}