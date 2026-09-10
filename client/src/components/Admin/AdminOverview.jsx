import React, { useState, useEffect } from "react";
import toast from "react-hot-toast";
import { Card, Chip, Skeleton, Button } from "../../ui";
import { api } from "../../services/api";

export default function AdminOverview() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    api.admin.courses.enrollmentAnalytics()
      .then((data) => {
        if (mounted) setAnalytics(data);
      })
      .catch(console.error)
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => { mounted = false; };
  }, []);

  const totalEnrolled = analytics?.totalEnrolled || 0;
  const totalCapacity = analytics?.totalCapacity || 0;
  const seatsFullCount = analytics?.seatsFullCourses || 0;
  const coursesAnalytics = analytics?.coursesAnalytics || [];

  const handleExportRosterCSV = () => {
    if (!coursesAnalytics || coursesAnalytics.length === 0) return;

    let csvContent = "Course Code,Course Title,Status,Max Capacity,Enrolled Count,Waitlist Count,Min CGPA,Student Name,Student Email,Enrolled Date\n";
    coursesAnalytics.forEach(c => {
      if (!c.enrolledStudents || c.enrolledStudents.length === 0) {
        csvContent += `"${c.courseCode}","${c.title}","${c.status}",${c.maxCapacity},0,${c.waitlistCount},${c.minCgpa},"N/A","N/A","N/A"\n`;
      } else {
        c.enrolledStudents.forEach(s => {
          csvContent += `"${c.courseCode}","${c.title}","${c.status}",${c.maxCapacity},${c.enrolledCount},${c.waitlistCount},${c.minCgpa},"${s.studentName}","${s.studentEmail}","${new Date(s.enrolledAt).toLocaleDateString()}"\n`;
        });
      }
    });

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `University_Enrollment_Roster_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const [currentUser, setCurrentUser] = useState(null);
  const [systemPolicy, setSystemPolicy] = useState(null);
  const isHeadAdmin = currentUser?.isHeadAdmin === true || currentUser?.role === "SUPER_ADMIN";

  // Dynamic RBAC check: if ADMIN has canExportRoster === false, block roster export
  const canExportRoster = isHeadAdmin || (systemPolicy?.rbacRules?.ADMIN?.canExportRoster !== false);

  // Override Modal State
  const [overrideModalOpen, setOverrideModalOpen] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [newCapacityInput, setNewCapacityInput] = useState(50);
  const [overrideReason, setOverrideReason] = useState("");
  const [savingOverride, setSavingOverride] = useState(false);
  const [overrideError, setOverrideError] = useState("");

  useEffect(() => {
    api.auth.getSelf()
      .then(user => setCurrentUser(user))
      .catch(console.error);

    api.admin.policy.get()
      .then(p => setSystemPolicy(p))
      .catch(console.error);
  }, []);

  const handleOpenOverrideModal = (course) => {
    setSelectedCourse(course);
    setNewCapacityInput(course.maxCapacity || 50);
    setOverrideReason("Emergency capacity expansion due to high student demand");
    setOverrideError("");
    setOverrideModalOpen(true);
  };

  const handleSaveOverride = async (e) => {
    e.preventDefault();
    if (!selectedCourse) return;

    if (!isHeadAdmin) {
      setOverrideError("Forbidden: Only Head Admin accounts can perform seat capacity overrides.");
      return;
    }

    setSavingOverride(true);
    setOverrideError("");
    try {
      await api.admin.courses.updateCapacity(selectedCourse._id, {
        maxCapacity: Number(newCapacityInput),
        reason: overrideReason.trim()
      });

      const data = await api.admin.courses.enrollmentAnalytics();
      setAnalytics(data);
      setOverrideModalOpen(false);
      toast.success(`Capacity updated to ${newCapacityInput} seats! Waitlisted students auto-promoted.`);
    } catch (err) {
      setOverrideError(err.message || "Capacity override failed.");
    } finally {
      setSavingOverride(false);
    }
  };

  return (
    <>
      <div className="pageHeader rowBetween">
        <div>
          <h2 className="h2">Operations Overview & Enrollment Analytics</h2>
          <p className="muted">Live system metrics, student enrollment requests, automated waitlists, and seat capacity controls.</p>
        </div>
        {canExportRoster ? (
          <Button onClick={handleExportRosterCSV} style={{ display: "flex", alignItems: "center", gap: "6px", background: "#166534" }}>
            📥 Export Roster Report (CSV/Excel)
          </Button>
        ) : (
          <Chip tone="warning">🔒 Roster Export Disabled by Head Admin Policy</Chip>
        )}
      </div>

      <div className="grid3">
        <Card className="cardPad hoverLift">
          <div className="muted tiny">TOTAL ENROLLED STUDENTS</div>
          <div className="bigNum">{totalEnrolled}</div>
          <Chip tone="success">Across {coursesAnalytics.length} Courses</Chip>
        </Card>

        <Card className="cardPad hoverLift">
          <div className="muted tiny">WAITLISTED STUDENTS</div>
          <div className="bigNum" style={{ color: analytics?.totalWaitlist > 0 ? "#d97706" : "inherit" }}>
            {analytics?.totalWaitlist || 0}
          </div>
          <Chip tone={analytics?.totalWaitlist > 0 ? "info" : "neutral"}>Auto-Promote Active</Chip>
        </Card>

        <Card className="cardPad hoverLift">
          <div className="muted tiny">COURSES WITH SEATS FULL</div>
          <div className="bigNum" style={{ color: seatsFullCount > 0 ? "#b91c1c" : "inherit" }}>{seatsFullCount}</div>
          <Chip tone={seatsFullCount > 0 ? "danger" : "neutral"}>Capacity Reached</Chip>
        </Card>
      </div>

      {/* --- LIVE ENROLLMENT ANALYTICS & STUDENT REQUEST TRACKER --- */}
      <div className="gridMain mt16">
        <Card className="cardPad stack">
          <div className="cardTitle" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>Live Student Course Enrollments ({coursesAnalytics.length} Courses)</span>
            <Chip tone="info">Auto-Cap @ 50 Students (Admin Override Enabled)</Chip>
          </div>
          <div className="muted">Track how many students are asking to enroll in each university elective in real-time.</div>
          <div className="divider mt8" />

          {loading ? (
            <div style={{ padding: "16px" }}>
              <Skeleton height="40px" style={{ marginBottom: "8px" }} />
              <Skeleton height="40px" />
            </div>
          ) : coursesAnalytics.length === 0 ? (
            <div className="muted" style={{ padding: "16px", textAlign: "center" }}>No course enrollment data found.</div>
          ) : (
            <div className="table mt12">
              <div className="tr th" style={{ gridTemplateColumns: "0.8fr 1.3fr 0.8fr 1.3fr 0.8fr 0.8fr" }}>
                <div>Code</div>
                <div>Title</div>
                <div>Status</div>
                <div>Seat Capacity Bar</div>
                <div>Enrolled / Waitlist</div>
                <div>Action</div>
              </div>
              {coursesAnalytics.map((c) => {
                const isFull = c.enrolledCount >= c.maxCapacity || c.status === "Seats Full";
                return (
                  <div key={c._id} className="tr row" style={{ gridTemplateColumns: "0.8fr 1.3fr 0.8fr 1.3fr 0.8fr 0.8fr" }}>
                    <div className="b">{c.courseCode}</div>
                    <div className="b">{c.title}</div>
                    <div>
                      <Chip tone={isFull ? "danger" : "success"}>
                        {isFull ? "Seats Full" : c.status}
                      </Chip>
                    </div>
                    <div>
                      <div style={{ background: "#e2e8f0", borderRadius: "8px", height: "10px", width: "100%", overflow: "hidden", marginBottom: "4px" }}>
                        <div 
                          style={{ 
                            width: `${Math.min(c.percentageFilled, 100)}%`, 
                            background: isFull ? "#ef4444" : "#22c55e", 
                            height: "100%",
                            transition: "width 0.4s ease" 
                          }} 
                        />
                      </div>
                      <span className="tiny muted">{c.enrolledCount} / {c.maxCapacity} seats ({c.percentageFilled}%)</span>
                    </div>
                    <div className="b" style={{ fontSize: "13px" }}>
                      {c.enrolledCount} Enrolled
                      {c.waitlistCount > 0 && <span style={{ color: "#d97706", display: "block", fontSize: "11px" }}>({c.waitlistCount} Waitlisted)</span>}
                    </div>
                    <div>
                      <Button 
                        variant="outline" 
                        onClick={() => handleOpenOverrideModal(c)}
                        style={{ padding: "4px 8px", fontSize: "11px" }}
                      >
                        Override Cap
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Enrolled Students Directory & Emergency Logs */}
        <Card className="cardPad stack">
          <div className="cardTitle">Head Admin Audit Trail & Emergency Override Logs</div>
          <div className="muted">Immutability audit trail tracking capacity overrides and waitlist promotions.</div>
          <div className="divider mt8" />
          <div style={{ maxHeight: "300px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "8px" }}>
            {coursesAnalytics.flatMap(c => 
              (c.capacityOverrideLogs || []).map(log => ({ ...log, courseCode: c.courseCode, courseTitle: c.title }))
            ).length === 0 ? (
              <div className="muted tiny" style={{ padding: "12px", textAlign: "center" }}>No emergency capacity overrides logged yet.</div>
            ) : (
              coursesAnalytics.flatMap(c => 
                (c.capacityOverrideLogs || []).map(log => ({ ...log, courseCode: c.courseCode, courseTitle: c.title }))
              ).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)).map((lg, i) => (
                <div key={i} style={{ padding: "8px 12px", background: "#fffbeb", borderRadius: "8px", border: "1px solid #fde68a", fontSize: "0.82rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div className="b" style={{ color: "#78350f" }}>{lg.adminName}</div>
                    <span className="tiny muted">{new Date(lg.timestamp).toLocaleDateString()}</span>
                  </div>
                  <div style={{ color: "#92400e", marginTop: "2px" }}>
                    Expanded <b>{lg.courseCode}</b> capacity ({lg.previousCapacity} → <b>{lg.newCapacity}</b> seats).
                  </div>
                  <div className="tiny muted" style={{ marginTop: "2px", fontStyle: "italic" }}>
                    " Reason: {lg.reason} "
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* --- HEAD ADMIN SEAT OVERRIDE FORM MODAL --- */}
      {overrideModalOpen && (
        <div style={{ position: "fixed", inset: 0, zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: "20px" }}>
          <div 
            onClick={() => setOverrideModalOpen(false)}
            style={{ position: "absolute", inset: 0, background: "rgba(15,23,42,0.4)", backdropFilter: "blur(4px)" }}
          />

          <div className="card" style={{ position: "relative", zIndex: 10, width: "100%", maxWidth: "480px", background: "rgba(255, 255, 255, 0.98)", boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)", borderRadius: "16px" }}>
            <div className="rowBetween" style={{ padding: "16px 20px", borderBottom: "1px solid var(--line)", alignItems: "center" }}>
              <div>
                <div style={{ fontWeight: "bold", fontSize: "16px" }}>Head Admin Capacity Override</div>
                <div className="muted tiny">{selectedCourse?.courseCode} - {selectedCourse?.title}</div>
              </div>
              <button
                type="button"
                onClick={() => setOverrideModalOpen(false)}
                style={{ border: "none", background: "transparent", cursor: "pointer", fontSize: "18px", color: "#64748b" }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveOverride} style={{ padding: "20px" }} className="stack">
              {!isHeadAdmin && (
                <div style={{ padding: "10px 14px", background: "#fef2f2", border: "1px solid #fca5a5", borderRadius: "10px", color: "#991b1b", fontSize: "12px", fontWeight: "600" }}>
                  🔒 Permission Guard: Standard Admin accounts cannot override course capacity limits. Head Admin credentials (`isHeadAdmin: true`) or Superadmin required to authorize this action.
                </div>
              )}

              {overrideError && (
                <div style={{ padding: "10px 14px", background: "#fef2f2", border: "1px solid #fca5a5", borderRadius: "10px", color: "#991b1b", fontSize: "12px" }}>
                  ⚠ {overrideError}
                </div>
              )}

              <div>
                <label className="label">New Maximum Seat Capacity *</label>
                <input
                  type="number"
                  className="input"
                  style={{ border: "1px solid var(--line)", padding: "10px 12px", borderRadius: "12px", width: "100%", background: "white", outline: "none", marginTop: "4px" }}
                  value={newCapacityInput}
                  onChange={(e) => setNewCapacityInput(e.target.value)}
                  min={selectedCourse?.enrolledCount || 1}
                  max={200}
                  required
                  disabled={!isHeadAdmin || savingOverride}
                />
                <span className="tiny muted" style={{ display: "block", marginTop: "4px" }}>
                  Current Enrolled: {selectedCourse?.enrolledCount} | Waitlisted: {selectedCourse?.waitlistCount}
                </span>
              </div>

              <div>
                <label className="label">Emergency Override Reason *</label>
                <textarea
                  className="input"
                  style={{ border: "1px solid var(--line)", padding: "10px 12px", borderRadius: "12px", width: "100%", background: "white", outline: "none", marginTop: "4px", minHeight: "80px" }}
                  placeholder="Justification logged in audit records..."
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  required
                  disabled={!isHeadAdmin || savingOverride}
                />
              </div>

              <div className="rowEnd" style={{ gap: "12px", marginTop: "12px" }}>
                <Button type="button" variant="outline" onClick={() => setOverrideModalOpen(false)} disabled={savingOverride}>
                  Cancel
                </Button>
                <Button type="submit" disabled={!isHeadAdmin || savingOverride}>
                  {savingOverride ? "Saving Override..." : "Confirm Override"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
