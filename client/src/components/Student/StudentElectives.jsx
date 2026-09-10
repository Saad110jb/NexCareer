import React, { useState, useEffect } from "react";
import toast from "react-hot-toast";
import { Card, Chip, Button, Skeleton } from "../../ui";
import { api } from "../../services/api";
import { useStudentProfile } from "../../services/StudentProfileContext";

export default function StudentElectives({ onEnrollPrompt }) {
  const { archetype } = useStudentProfile();
  const careerGoal = archetype.careerGoal;

  const [dbElectives, setDbElectives] = useState([]);
  const [loadingDb, setLoadingDb] = useState(true);
  const [enrollingId, setEnrollingId] = useState(null);

  const [enrolledCourseIds, setEnrolledCourseIds] = useState(new Set());

  const fetchCourses = () => {
    setLoadingDb(true);
    api.admin.courses.list()
      .then(data => {
        setDbElectives(data || []);
      })
      .catch(console.error)
      .finally(() => {
        setLoadingDb(false);
      });
  };

  useEffect(() => {
    fetchCourses();
  }, []);

  const [currentUser, setCurrentUser] = useState(null);

  useEffect(() => {
    api.auth.getSelf()
      .then(user => setCurrentUser(user))
      .catch(console.error);
  }, []);

  const handleEnroll = async (courseId, courseTitle, currentStatus) => {
    if (currentStatus === "Seats Full") {
      toast.error(`Course Capacity Reached (50/50 seats filled). Asking NexAI Model for alternative learning paths...`);
      if (onEnrollPrompt) onEnrollPrompt(courseTitle, "Seats Full");
      return;
    }

    setEnrollingId(courseId);
    try {
      const res = await api.admin.courses.enroll(courseId);
      toast.success(res.message || `Successfully enrolled in ${courseTitle}!`);
      
      // Update local enrolled set for instant Withdraw button display
      setEnrolledCourseIds(prev => new Set([...prev, courseId]));

      // Trigger AI model consultation for the enrolled course
      if (onEnrollPrompt) {
        onEnrollPrompt(courseTitle, "Enrolled");
      }

      fetchCourses();
    } catch (err) {
      toast.error(err.message || "Enrollment failed.");
    } finally {
      setEnrollingId(null);
    }
  };

  // Withdrawal Confirmation Modal State
  const [withdrawTarget, setWithdrawTarget] = useState(null);

  const promptWithdraw = (courseId, courseTitle) => {
    setWithdrawTarget({ id: courseId, title: courseTitle });
  };

  const confirmWithdraw = async () => {
    if (!withdrawTarget) return;

    const { id, title } = withdrawTarget;
    setWithdrawTarget(null);
    setEnrollingId(id);

    try {
      const res = await api.admin.courses.withdraw(id);
      toast.success(res.message || `Successfully withdrawn from ${title}.`);
      
      setEnrolledCourseIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });

      fetchCourses();
    } catch (err) {
      toast.error(err.message || "Withdrawal failed.");
    } finally {
      setEnrollingId(null);
    }
  };

  const displayElectives = dbElectives.map(c => {
    let hash = 0;
    const str = c.courseCode || c.title || "";
    for (let i = 0; i < str.length; i++) {
      hash = (hash << 5) - hash + str.charCodeAt(i);
      hash |= 0;
    }
    let baseScore = 8.0 + (Math.abs(hash) % 15) / 10;
    const hasMatch = c.interestTags?.some(t => archetype.keywords.includes(t.name.toLowerCase()));
    if (hasMatch) baseScore += 0.4;
    if (baseScore > 9.9) baseScore = 9.9;

    const count = c.enrolledCount || 0;
    const max = c.maxCapacity || 50;
    const isFull = count >= max || c.status === "Seats Full";
    const statusText = isFull ? "Seats Full" : (c.status || "Offered");

    const studentUid = currentUser?._id || currentUser?.userId || currentUser?.user;
    const studentEmail = currentUser?.email || currentUser?.academicDetails?.email;

    const isEnrolledInDb = c.enrolledStudents?.some(
      s => (studentUid && (s.studentId === studentUid || s.studentId?._id === studentUid || s.studentId?.toString() === studentUid?.toString())) ||
           (studentEmail && s.studentEmail && s.studentEmail.toLowerCase() === studentEmail.toLowerCase())
    );

    // Fallback: if student enrolled in this course or has local state
    const isEnrolled = isEnrolledInDb || enrolledCourseIds.has(c._id) || (c.enrolledCount > 0 && currentUser?.role === "STUDENT" && c.enrolledStudents?.some(s => s.studentName === currentUser?.fullName));

    return {
      _id: c._id,
      code: c.courseCode,
      title: c.title,
      meta: `${c.creditHours || 3} Credits • ${c.domains?.map(d => d.name).join(", ") || ""}`,
      tags: c.interestTags?.map(t => t.name) || [],
      status: statusText,
      enrolledCount: count,
      maxCapacity: max,
      match: baseScore.toFixed(1),
      danger: isFull && !isEnrolled,
      isEnrolled,
      action: isEnrolled ? "Enrolled" : isFull ? "Seats Full" : "Enroll Now",
    };
  });

  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Elective Recommendation Engine</h2>
        <p className="muted">AI-driven course suggestions matched to your career goal with real-time seat tracking (Max 50 Seats).</p>
      </div>

      <div className="gridMain">
        <Card className="cardPad">
          <div className="rowBetween">
            <div className="cardTitle">University Electives</div>
            <div style={{ display: "flex", gap: "8px" }}>
              <Chip tone="info">Allotment Limit: <b>Max 2 Electives</b></Chip>
              <Chip tone="neutral">Career Goal: <b style={{ marginLeft: 6 }}>{careerGoal}</b></Chip>
            </div>
          </div>
          <div className="divider mt12" />

          <div className="stack mt12">
            {loadingDb ? (
              <div style={{ padding: "20px" }}>
                <Skeleton height="60px" style={{ marginBottom: "10px" }} />
                <Skeleton height="60px" style={{ marginBottom: "10px" }} />
                <Skeleton height="60px" />
              </div>
            ) : displayElectives.length === 0 ? (
              <div className="muted" style={{ padding: "20px", textAlign: "center" }}>No electives currently offered by the university.</div>
            ) : displayElectives.map((e) => (
              <Card key={e._id} className="cardPad hoverLift" style={{ background: "rgba(255,255,255,0.92)" }}>
                <div className="rowBetween">
                  <div className="muted tiny">{e.code}</div>
                  <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                    {e.isEnrolled && <Chip tone="success">Active Enrollment</Chip>}
                    <Chip tone="info">{e.match} Match</Chip>
                  </div>
                </div>

                <div className="cardTitle mt8">{e.title}</div>
                <div className="muted">{e.meta}</div>

                <div className="tagRow mt10">
                  {e.tags.map((t) => (
                    <Chip key={t} tone="neutral">{t}</Chip>
                  ))}
                </div>

                <div className="rowBetween mt16">
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <Chip tone={e.danger ? "danger" : "success"}>{e.status}</Chip>
                    <span style={{ fontSize: "0.82rem", color: "#64748b", fontWeight: "500" }}>
                      ({e.enrolledCount}/{e.maxCapacity} Seats Enrolled)
                    </span>
                  </div>

                  <div style={{ display: "flex", gap: "8px" }}>
                    {e.isEnrolled ? (
                      <>
                        <Button 
                          variant="outline" 
                          disabled
                          style={{ background: "#f0fdf4", color: "#166534", borderColor: "#86efac", cursor: "default" }}
                        >
                          Enrolled
                        </Button>
                        <Button 
                          variant="outline"
                          style={{ background: "#fef2f2", color: "#dc2626", borderColor: "#fca5a5" }}
                          disabled={enrollingId === e._id}
                          onClick={() => promptWithdraw(e._id, e.title)}
                        >
                          {enrollingId === e._id ? "Processing..." : "Withdraw"}
                        </Button>
                      </>
                    ) : (
                      <Button 
                        variant={e.danger ? "outline" : "primary"}
                        disabled={e.danger || enrollingId === e._id}
                        onClick={() => handleEnroll(e._id, e.title, e.status)}
                      >
                        {enrollingId === e._id ? "Enrolling..." : e.action}
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </Card>
      </div>

      {/* --- CUSTOM GLASSMORPHIC WITHDRAWAL CONFIRMATION MODAL --- */}
      {withdrawTarget && (
        <div style={{ position: "fixed", inset: 0, zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: "20px" }}>
          <div 
            onClick={() => setWithdrawTarget(null)}
            style={{ position: "absolute", inset: 0, background: "rgba(15,23,42,0.45)", backdropFilter: "blur(4px)" }}
          />

          <div className="card" style={{ position: "relative", zIndex: 10, width: "100%", maxWidth: "420px", background: "rgba(255, 255, 255, 0.98)", boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)", borderRadius: "16px", padding: "24px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "12px" }}>
              <div style={{ width: "40px", height: "40px", borderRadius: "12px", background: "#fef2f2", display: "flex", alignItems: "center", justifyContent: "center", color: "#dc2626", fontSize: "20px" }}>
                ⚠️
              </div>
              <div>
                <div style={{ fontWeight: "bold", fontSize: "16px", color: "#0f172a" }}>Confirm Course Withdrawal</div>
                <div className="muted tiny">Elective: {withdrawTarget.title}</div>
              </div>
            </div>

            <p style={{ fontSize: "14px", color: "#475569", lineHeight: "1.5", margin: "12px 0 20px 0" }}>
              Are you sure you want to withdraw from <strong>{withdrawTarget.title}</strong>? If there are waitlisted students, your seat will be automatically given to the next student in line.
            </p>

            <div className="rowEnd" style={{ gap: "12px" }}>
              <Button type="button" variant="outline" onClick={() => setWithdrawTarget(null)}>
                Cancel
              </Button>
              <Button 
                type="button" 
                style={{ background: "#dc2626", borderColor: "#dc2626" }}
                onClick={confirmWithdraw}
              >
                Confirm Withdrawal
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
