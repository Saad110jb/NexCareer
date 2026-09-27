import React, { useMemo, useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  Users,
  BookOpen,
  MessageSquare,
  BarChart3,
  AlertTriangle,
  FileText,
  StickyNote,
  TrendingDown,
  TrendingUp,
  ArrowRight,
} from "lucide-react";
import { Button, Card, Chip, Page, Shell, Spinner } from "../ui";
import { api } from "../services/api";
import toast from "react-hot-toast";

// Feature components
import StudentProfileViewer from "../components/Counselor/StudentProfileViewer";
import RecommendationControl from "../components/Counselor/RecommendationControl";
import FeedbackNotes from "../components/Counselor/FeedbackNotes";
import Messaging from "../components/Counselor/Messaging";
import Analytics from "../components/Counselor/Analytics";
import AlertSystem from "../components/Counselor/AlertSystem";
import ReportGenerator from "../components/Counselor/ReportGenerator";

export default function Counselor() {
  const { view } = useParams();
  const navigate = useNavigate();
  const current = view || "dashboard";

  // Shared student list (loaded once, passed to child components)
  const [students, setStudents] = useState([]);
  const [studentsLoaded, setStudentsLoaded] = useState(false);

  // For cross-component navigation (e.g., alert → notes for a specific student)
  const [targetStudentId, setTargetStudentId] = useState(null);

  useEffect(() => {
    loadStudents();
  }, []);

  const loadStudents = async () => {
    try {
      const data = await api.counselor.getStudents();
      setStudents(data.students || []);
      setStudentsLoaded(true);
    } catch {
      // Silently fail — individual components will show their own errors
      setStudentsLoaded(true);
    }
  };

  // Cross-component navigation handler
  const handleSelectStudent = useCallback(
    (studentId, targetView) => {
      setTargetStudentId(studentId);
      navigate(`/counselor/${targetView}`);
    },
    [navigate]
  );

  const navItems = useMemo(
    () => [
      { to: "/counselor/dashboard", label: "Dashboard", icon: <LayoutDashboard size={18} /> },
      { to: "/counselor/students", label: "Students", icon: <Users size={18} /> },
      { to: "/counselor/recommendations", label: "Recommendations", icon: <BookOpen size={18} /> },
      { to: "/counselor/notes", label: "Notes", icon: <StickyNote size={18} /> },
      { to: "/counselor/messages", label: "Messages", icon: <MessageSquare size={18} /> },
      { to: "/counselor/analytics", label: "Analytics", icon: <BarChart3 size={18} /> },
      { to: "/counselor/reports", label: "Reports", icon: <FileText size={18} /> },
    ],
    []
  );

  return (
    <Shell accent="green" brandSub="Counselor" title="Counselor Portal" navItems={navItems}>
      <Page>
        {current === "dashboard" && (
          <CounselorDashboard
            students={students}
            onSelectStudent={handleSelectStudent}
          />
        )}
        {current === "students" && (
          <StudentProfileViewer onSelectStudent={handleSelectStudent} />
        )}
        {current === "recommendations" && (
          <RecommendationControl
            studentId={targetStudentId}
            students={students}
          />
        )}
        {current === "notes" && (
          <FeedbackNotes
            studentId={targetStudentId}
            students={students}
          />
        )}
        {current === "messages" && (
          <Messaging studentId={targetStudentId} />
        )}
        {current === "analytics" && <Analytics />}
        {current === "alerts" && (
          <AlertSystem onSelectStudent={handleSelectStudent} />
        )}
        {current === "reports" && (
          <ReportGenerator students={students} />
        )}
      </Page>
    </Shell>
  );
}

// ============================================================
// DASHBOARD — Aggregated overview with live data
// ============================================================
function CounselorDashboard({ students, onSelectStudent }) {
  const [stats, setStats] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    loadDashboard();
  }, []);

  const loadDashboard = async () => {
    try {
      setLoading(true);
      const [statsData, alertsData] = await Promise.all([
        api.counselor.getStats(),
        api.counselor.getAlerts(),
      ]);
      setStats(statsData);
      setAlerts(alertsData.students || []);
    } catch (err) {
      toast.error("Failed to load dashboard data");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="center" style={{ padding: 60 }}>
        <Spinner size={32} />
        <div className="muted mt12">Loading dashboard...</div>
      </div>
    );
  }

  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Counselor Dashboard</h2>
        <p className="muted">Overview of your mentorship activity and student alerts.</p>
      </div>

      {/* Stats Grid */}
      <div className="grid3">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0 }}>
          <Card className="cardPad hoverLift">
            <div className="muted tiny">ACTIVE STUDENTS</div>
            <div className="bigNum">{stats?.activeStudents || 0}</div>
            <Button
              variant="ghost"
              style={{ marginTop: 8, fontSize: 12, padding: "6px 10px" }}
              onClick={() => navigate("/counselor/students")}
            >
              View All <ArrowRight size={12} style={{ marginLeft: 4 }} />
            </Button>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }}>
          <Card className="cardPad hoverLift" style={{ background: alerts.length > 0 ? "rgba(239,68,68,0.06)" : "rgba(34,197,94,0.06)" }}>
            <div className="muted tiny">AT-RISK STUDENTS</div>
            <div className="bigNum" style={{ color: alerts.length > 0 ? "#dc2626" : "#16a34a" }}>
              {alerts.length}
            </div>
            {alerts.length > 0 && (
              <Button
                variant="ghost"
                style={{ marginTop: 8, fontSize: 12, padding: "6px 10px", color: "#dc2626" }}
                onClick={() => navigate("/counselor/alerts")}
              >
                Review Alerts <AlertTriangle size={12} style={{ marginLeft: 4 }} />
              </Button>
            )}
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}>
          <Card className="cardPad hoverLift">
            <div className="muted tiny">MENTORSHIP ACTIVITY</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}>
              <div>
                <div className="b" style={{ fontSize: 20 }}>{stats?.totalSessions || 0}</div>
                <div className="muted tiny">Sessions</div>
              </div>
              <div>
                <div className="b" style={{ fontSize: 20 }}>{stats?.totalNotes || 0}</div>
                <div className="muted tiny">Notes</div>
              </div>
              <div>
                <div className="b" style={{ fontSize: 20 }}>{stats?.totalMessages || 0}</div>
                <div className="muted tiny">Messages</div>
              </div>
              <div>
                <div className="b" style={{ fontSize: 20 }}>{stats?.totalRecActions || 0}</div>
                <div className="muted tiny">Rec. Actions</div>
              </div>
            </div>
          </Card>
        </motion.div>
      </div>

      {/* At-Risk Alerts Section */}
      {alerts.length > 0 && (
        <>
          <div className="sectionTitle mt16">
            <AlertTriangle size={16} style={{ verticalAlign: -2, marginRight: 6, color: "#dc2626" }} />
            Priority Alerts: At-Risk Students
          </div>

          <div className="grid3 mt12" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))" }}>
            {alerts.slice(0, 6).map((alert, i) => (
              <motion.div
                key={alert._id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06, duration: 0.3 }}
              >
                <Card
                  className="cardPad hoverLift"
                  style={{
                    borderLeft: `4px solid ${alert.severity === "HIGH" ? "#dc2626" : "#f59e0b"}`,
                  }}
                >
                  <div className="rowBetween">
                    <div>
                      <div className="cardTitle">{alert.fullName}</div>
                      <div className="muted tiny">{alert.email}</div>
                    </div>
                    <Chip tone={alert.severity === "HIGH" ? "danger" : "neutral"}>
                      {alert.severity === "HIGH" ? "High Risk" : "Medium"}
                    </Chip>
                  </div>

                  <div className="notice mt12" style={{ fontSize: 13 }}>
                    <b>Alert:</b> {alert.reasons[0]}
                  </div>

                  <div className="rowBetween mt16">
                    <Button
                      variant="outline"
                      style={{ fontSize: 12, padding: "8px 12px" }}
                      onClick={() => onSelectStudent(alert._id, "students")}
                    >
                      Review File
                    </Button>
                    <Button
                      className="btn-dark"
                      style={{ fontSize: 12, padding: "8px 12px" }}
                      onClick={() => onSelectStudent(alert._id, "notes")}
                    >
                      Add Note
                    </Button>
                  </div>
                </Card>
              </motion.div>
            ))}
          </div>

          {alerts.length > 6 && (
            <div className="center mt12">
              <Button variant="outline" onClick={() => navigate("/counselor/alerts")}>
                View All {alerts.length} Alerts
              </Button>
            </div>
          )}
        </>
      )}

      {/* Quick Actions */}
      <Card className="cardPad mt16">
        <div className="cardTitle">Quick Actions</div>
        <div className="muted mt6">Jump to key features of the counselor module.</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 10 }} className="mt12">
          {[
            { label: "Student Profiles", view: "students", icon: <Users size={16} />, color: "rgba(37,99,235,0.08)" },
            { label: "Edit Roadmaps", view: "recommendations", icon: <BookOpen size={16} />, color: "rgba(34,197,94,0.08)" },
            { label: "Add Notes", view: "notes", icon: <StickyNote size={16} />, color: "rgba(124,58,237,0.08)" },
            { label: "Messages", view: "messages", icon: <MessageSquare size={16} />, color: "rgba(37,99,235,0.08)" },
            { label: "Analytics", view: "analytics", icon: <BarChart3 size={16} />, color: "rgba(34,197,94,0.08)" },
            { label: "Generate Report", view: "reports", icon: <FileText size={16} />, color: "rgba(124,58,237,0.08)" },
          ].map((action) => (
            <button
              key={action.view}
              onClick={() => navigate(`/counselor/${action.view}`)}
              type="button"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "14px 16px",
                borderRadius: 14,
                border: "1px solid rgba(11,18,32,0.08)",
                background: action.color,
                cursor: "pointer",
                textAlign: "left",
                fontWeight: 700,
                fontSize: 13,
                transition: "transform 0.15s ease, box-shadow 0.15s ease",
              }}
              onMouseEnter={(e) => { e.target.style.transform = "translateY(-2px)"; }}
              onMouseLeave={(e) => { e.target.style.transform = "translateY(0)"; }}
            >
              {action.icon}
              {action.label}
            </button>
          ))}
        </div>
      </Card>

      {/* Recent Students (if available) */}
      {students.length > 0 && (
        <Card className="cardPad mt16">
          <div className="rowBetween">
            <div className="cardTitle">Recent Students</div>
            <Button variant="ghost" style={{ fontSize: 12 }} onClick={() => navigate("/counselor/students")}>
              View All
            </Button>
          </div>

          <div className="table mt12">
            <div className="tr th">
              <div>Student</div>
              <div>Major</div>
              <div>CGPA</div>
              <div>Skills</div>
              <div>Status</div>
            </div>

            {students.slice(0, 5).map((s) => {
              const cgpa = s.academicRepository?.cgpa;
              const skillCount = s.aiIntelligenceHub?.verifiedSkills?.length || 0;
              const gapCount = s.aiIntelligenceHub?.skillGapReport?.identifiedGaps?.length || 0;
              const isAtRisk = gapCount >= 3 || (cgpa != null && cgpa < 2.0);

              return (
                <button
                  key={s._id}
                  className="tr row"
                  type="button"
                  onClick={() => onSelectStudent(s._id, "students")}
                >
                  <div>
                    <div className="b">{s.fullName}</div>
                    <div className="muted tiny">{s.email}</div>
                  </div>
                  <div>{s.major || "CS"}</div>
                  <div>
                    <span className="b">{cgpa != null ? cgpa.toFixed(2) : "—"}</span>
                  </div>
                  <div>
                    <Chip tone={gapCount >= 3 ? "danger" : skillCount > 0 ? "success" : "neutral"}>
                      {skillCount} verified
                    </Chip>
                  </div>
                  <div>
                    {isAtRisk ? (
                      <Chip tone="danger"><TrendingDown size={12} /> At Risk</Chip>
                    ) : (
                      <Chip tone="success"><TrendingUp size={12} /> On Track</Chip>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </Card>
      )}
    </>
  );
}