import React, { useState, useEffect } from "react";
import toast from "react-hot-toast";
import { Card, Chip, Button, Skeleton } from "../../ui";
import { api } from "../../services/api";

export default function AdminAlerts() {
  const [notifications, setNotifications] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [pendingAdmins, setPendingAdmins] = useState([]);
  const [lockedUsers, setLockedUsers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Broadcast state
  const [broadcastText, setBroadcastText] = useState("");
  const [broadcastTarget, setBroadcastTarget] = useState("ALL");
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  const isHeadAdmin = currentUser?.isHeadAdmin === true || currentUser?.role === "SUPER_ADMIN";

  const fetchAlertsData = async () => {
    setLoading(true);
    try {
      const [notifs, enrollData, selfUser] = await Promise.all([
        api.notifications.list({ unreadOnly: false }),
        api.admin.courses.enrollmentAnalytics().catch(() => null),
        api.auth.getSelf().catch(() => null)
      ]);

      setNotifications(notifs || []);
      setAnalytics(enrollData);
      setCurrentUser(selfUser);

      if (selfUser?.isHeadAdmin || selfUser?.role === "SUPER_ADMIN") {
        const pending = await api.admin.users.pending().catch(() => []);
        setPendingAdmins(pending || []);
      }
    } catch (err) {
      console.error("Failed to load alerts data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAlertsData();
  }, []);

  const handleSendBroadcast = async (e) => {
    e.preventDefault();
    if (!broadcastText.trim()) return;

    setSendingBroadcast(true);
    try {
      const res = await api.notifications.broadcast({
        message: broadcastText.trim(),
        targetRole: broadcastTarget,
        priority: "HIGH"
      });
      toast.success(res.message || "System broadcast dispatched successfully!");
      setBroadcastText("");
      fetchAlertsData();
    } catch (err) {
      toast.error(err.message || "Broadcast failed.");
    } finally {
      setSendingBroadcast(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.notifications.markAllAsRead();
      toast.success("All alerts marked as read.");
      fetchAlertsData();
    } catch (err) {
      toast.error(err.message || "Failed to mark alerts as read.");
    }
  };

  const capacitySpikeCourses = analytics?.coursesAnalytics?.filter(
    c => c.percentageFilled >= 80 || c.waitlistCount > 0
  ) || [];

  return (
    <>
      <div className="pageHeader rowBetween">
        <div>
          <h2 className="h2">Live System Incident & Incident Alerts Center</h2>
          <p className="muted">Real-time system telemetry, capacity spikes, lockouts, and Head Admin broadcast dispatch.</p>
        </div>
        <Button variant="outline" onClick={handleMarkAllRead}>
          ✓ Mark All as Read
        </Button>
      </div>

      {/* --- HEAD ADMIN BROADCAST DISPATCHER PANEL --- */}
      {isHeadAdmin && (
        <Card className="cardPad stack mb16" style={{ background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)", color: "white" }}>
          <div className="cardTitle" style={{ color: "#38bdf8", display: "flex", alignItems: "center", gap: "8px" }}>
            📢 Dispatch High-Priority System Broadcast
          </div>
          <div className="muted tiny" style={{ color: "#94a3b8" }}>
            Send an instant high-priority announcement banner to all registered students, counselors, or faculty members.
          </div>
          <form onSubmit={handleSendBroadcast} style={{ marginTop: "12px" }} className="stack">
            <div style={{ display: "flex", gap: "12px" }}>
              <select
                value={broadcastTarget}
                onChange={(e) => setBroadcastTarget(e.target.value)}
                style={{ background: "#334155", color: "white", border: "1px solid #475569", borderRadius: "10px", padding: "8px 12px", outline: "none", fontSize: "13px" }}
              >
                <option value="ALL">Target: All Users (Global)</option>
                <option value="STUDENT">Target: Students Only</option>
                <option value="COUNSELOR">Target: Counselors Only</option>
                <option value="ADMIN">Target: Department Admins</option>
              </select>
              <input
                type="text"
                className="input"
                style={{ flex: 1, background: "#1e293b", color: "white", border: "1px solid #475569", borderRadius: "10px", padding: "8px 14px" }}
                placeholder="Type high-priority system alert (e.g., 'Elective enrollment deadline extended by 24 hours')..."
                value={broadcastText}
                onChange={(e) => setBroadcastText(e.target.value)}
                required
              />
              <Button type="submit" style={{ background: "#0284c7" }} disabled={sendingBroadcast}>
                {sendingBroadcast ? "Dispatching..." : "Broadcast Alert"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* --- INCIDENT SUMMARY TILES --- */}
      <div className="grid3 mb16">
        <Card className="cardPad hoverLift">
          <div className="muted tiny">CAPACITY SPIKES (80%+ FULL)</div>
          <div className="bigNum" style={{ color: capacitySpikeCourses.length > 0 ? "#eab308" : "inherit" }}>
            {capacitySpikeCourses.length}
          </div>
          <Chip tone={capacitySpikeCourses.length > 0 ? "warning" : "neutral"}>
            {capacitySpikeCourses.length > 0 ? "Seats Near Cap" : "Normal Load"}
          </Chip>
        </Card>

        <Card className="cardPad hoverLift">
          <div className="muted tiny">UNAPPROVED USER REGISTRATIONS</div>
          <div className="bigNum" style={{ color: pendingAdmins.length > 0 ? "#ef4444" : "inherit" }}>
            {pendingAdmins.length}
          </div>
          <Chip tone={pendingAdmins.length > 0 ? "danger" : "neutral"}>
            {pendingAdmins.length > 0 ? "Approval Required" : "All Approved"}
          </Chip>
        </Card>

        <Card className="cardPad hoverLift">
          <div className="muted tiny">ACTIVE WAITLISTED COURSES</div>
          <div className="bigNum" style={{ color: analytics?.totalWaitlist > 0 ? "#d97706" : "inherit" }}>
            {analytics?.totalWaitlist || 0}
          </div>
          <Chip tone={analytics?.totalWaitlist > 0 ? "warning" : "neutral"}>Auto-Promote Active</Chip>
        </Card>
      </div>

      <div className="gridMain">
        {/* Left Column: Live Notifications Feed */}
        <Card className="cardPad stack">
          <div className="cardTitle">Real-Time System Telemetry & Logs</div>
          <div className="muted">Chronological feed of automated system updates, course enrollments, and alerts.</div>
          <div className="divider mt8" />

          {loading ? (
            <div style={{ padding: "16px" }}>
              <Skeleton height="35px" style={{ marginBottom: "8px" }} />
              <Skeleton height="35px" />
            </div>
          ) : notifications.length === 0 ? (
            <div className="muted" style={{ padding: "24px", textAlign: "center" }}>
              No critical system alerts found. System running normally.
            </div>
          ) : (
            <div style={{ maxHeight: "400px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "8px" }}>
              {notifications.map((n) => (
                <div 
                  key={n._id} 
                  style={{ 
                    padding: "10px 14px", 
                    background: n.isRead ? "#f8fafc" : "#f0f9ff", 
                    borderRadius: "10px", 
                    border: n.isRead ? "1px solid #e2e8f0" : "1px solid #bae6fd",
                    fontSize: "0.88rem"
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                    <Chip tone={n.message.includes("ANNOUNCEMENT") ? "info" : n.isRead ? "neutral" : "success"} className="tiny">
                      {n.type || "SYSTEM_UPDATE"}
                    </Chip>
                    <span className="tiny muted">{new Date(n.createdAt).toLocaleTimeString()}</span>
                  </div>
                  <div style={{ color: "#0f172a", fontWeight: n.isRead ? "normal" : "600" }}>{n.message}</div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Right Column: Capacity Spikes & Security Audits */}
        <div className="stack">
          {/* Capacity Spikes Box */}
          <Card className="cardPad stack">
            <div className="cardTitle" style={{ color: "#d97706" }}>Course Capacity & Waitlist Spikes</div>
            <div className="muted tiny">Electives requiring head admin capacity expansion.</div>
            <div className="divider mt8" />

            {capacitySpikeCourses.length === 0 ? (
              <div className="muted tiny" style={{ padding: "12px", textAlign: "center" }}>No capacity spike alerts at this time.</div>
            ) : (
              capacitySpikeCourses.map(c => (
                <div key={c._id} style={{ padding: "8px 12px", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "8px", fontSize: "12px" }}>
                  <div className="b" style={{ color: "#78350f" }}>{c.courseCode} - {c.title}</div>
                  <div style={{ color: "#92400e", marginTop: "2px" }}>
                    {c.enrolledCount}/{c.maxCapacity} seats filled ({c.percentageFilled}%)
                    {c.waitlistCount > 0 && <b style={{ color: "#dc2626", display: "block" }}>Waitlist: {c.waitlistCount} students waiting!</b>}
                  </div>
                </div>
              ))
            )}
          </Card>

          {/* Unapproved Admin Registrations */}
          {pendingAdmins.length > 0 && (
            <Card className="cardPad stack" style={{ background: "#fef2f2", borderColor: "#fca5a5" }}>
              <div className="cardTitle" style={{ color: "#991b1b" }}>Pending Approvals ({pendingAdmins.length})</div>
              <div className="muted tiny">User accounts requesting administrative access.</div>
              {pendingAdmins.map(p => (
                <div key={p._id} style={{ padding: "8px", background: "white", borderRadius: "6px", border: "1px solid #fee2e2", fontSize: "12px" }}>
                  <b>{p.fullName}</b> ({p.email}) - <Chip tone="warning" className="tiny">{p.role}</Chip>
                </div>
              ))}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
