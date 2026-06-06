import React, { useMemo, useState, useEffect, useCallback } from "react";
import { useParams } from "react-router-dom";
import {
  ShieldCheck, KeyRound, FileText, Settings2, BookOpen,
  UserPlus, Check, AlertCircle, Eye, EyeOff, Loader,
  ExternalLink, Star, Users, Search, Filter,
  Zap, Brain, Clock, Activity, Terminal, Play, Calendar,
  TrendingUp, Database, ToggleRight, ToggleLeft, ChevronDown
} from "lucide-react";
import { Button, Card, Chip, Page, Shell } from "../ui";
import { api } from "../services/api";
import SuperAdminDashboard from "./SuperAdminDashboard";

export default function SuperAdmin() {
  const { view } = useParams();
  const current = view || "dashboard";

  const navItems = useMemo(
    () => [
      { to: "/super-admin/dashboard", label: "Dashboard",  icon: <ShieldCheck size={18} /> },
      { to: "/super-admin/security", label: "Security",  icon: <KeyRound size={18} /> },
      { to: "/super-admin/courses",  label: "Courses",   icon: <BookOpen size={18} /> },
      { to: "/super-admin/audit",    label: "Audit",     icon: <FileText size={18} /> },
      { to: "/super-admin/system",   label: "System",    icon: <Settings2 size={18} /> },
    ],
    []
  );

  return (
    <Shell accent="purple" brandSub="Super Admin" title="Governance & Security" navItems={navItems}>
      <Page>
        {(current === "dashboard" || current === "overview") && <SuperAdminDashboard />}
        {current === "security" && <SASecurity />}
        {current === "courses"  && <SAExternalCourses />}
        {current === "audit"    && <SAAudit />}
        {current === "system"   && <SASystem />}
      </Page>
    </Shell>
  );
}

// ─── OVERVIEW ─────────────────────────────────────────────────────────────────

function SAOverview() {
  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Platform Governance</h2>
        <p className="muted">High-sensitivity controls and audit posture (mock).</p>
      </div>

      <div className="grid3">
        <Card className="cardPad hoverLift">
          <div className="muted tiny">SECURITY SCORE</div>
          <div className="bigNum">A-</div>
          <Chip tone="success">Stable</Chip>
        </Card>
        <Card className="cardPad hoverLift">
          <div className="muted tiny">AUDIT EVENTS</div>
          <div className="bigNum">128</div>
          <Chip tone="info">last 24h</Chip>
        </Card>
        <Card className="cardPad hoverLift">
          <div className="muted tiny">POLICY CHANGES</div>
          <div className="bigNum">3</div>
          <Chip tone="danger">review</Chip>
        </Card>
      </div>
    </>
  );
}

// ─── SECURITY ─────────────────────────────────────────────────────────────────

function SASecurity() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  // Key Rotation State
  const [keyRotating, setKeyRotating] = useState(false);
  const [keyRotationResult, setKeyRotationResult] = useState(null);

  // Locked Accounts State
  const [lockedUsers, setLockedUsers] = useState([]);
  const [loadingLocked, setLoadingLocked] = useState(false);
  const [lockedError, setLockedError] = useState(null);
  const [unlockingId, setUnlockingId] = useState(null);

  // Head Admins State
  const [headAdmins, setHeadAdmins] = useState([]);
  const [loadingHA, setLoadingHA] = useState(false);
  const [haError, setHAError] = useState(null);
  const [revokingId, setRevokingId] = useState(null);

  const emailRegex = /^[a-zA-Z0-9._%+-]+@([a-zA-Z0-9-]+\.)*nu\.edu\.pk$/i;
  const isEmailValid = !email || emailRegex.test(email);

  const fetchLockedUsers = useCallback(async () => {
    setLoadingLocked(true);
    setLockedError(null);
    try {
      const data = await api.superadmin.security.getLockedUsers();
      setLockedUsers(data);
    } catch (err) {
      setLockedError(err.message || "Failed to load locked users.");
    } finally {
      setLoadingLocked(false);
    }
  }, []);

  const fetchHeadAdmins = useCallback(async () => {
    setLoadingHA(true);
    setHAError(null);
    try {
      const data = await api.superadmin.security.getHeadAdmins();
      setHeadAdmins(data);
    } catch (err) {
      setHAError(err.message || "Failed to load Head Admins.");
    } finally {
      setLoadingHA(false);
    }
  }, []);

  useEffect(() => {
    fetchLockedUsers();
    fetchHeadAdmins();
  }, [fetchLockedUsers, fetchHeadAdmins]);

  const handleRotateKeys = async () => {
    if (!window.confirm("WARNING: Rotating system security keys will immediately invalidate ALL active sessions (including your own). Everyone will be forced to log in again. Do you want to proceed?")) {
      return;
    }
    setKeyRotating(true);
    setKeyRotationResult(null);
    try {
      const data = await api.superadmin.security.rotateKeys();
      setKeyRotationResult({ success: true, message: data.message });
    } catch (err) {
      setKeyRotationResult({ success: false, message: err.message || "Key rotation failed." });
    } finally {
      setKeyRotating(false);
    }
  };

  const handleUnlockUser = async (userId) => {
    setUnlockingId(userId);
    try {
      await api.superadmin.security.unlockUser(userId);
      setLockedUsers(prev => prev.filter(u => u._id !== userId));
    } catch (err) {
      alert("Failed to unlock user: " + err.message);
    } finally {
      setUnlockingId(null);
    }
  };

  const handleProvision = async (e) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      setResult({ success: false, message: "Name and email are required." });
      return;
    }
    if (!emailRegex.test(email.trim())) {
      setResult({ success: false, message: "A valid university email address (nu.edu.pk) is required." });
      return;
    }

    setLoading(true);
    setResult(null);
    try {
      const data = await api.superadmin.createHeadAdmin(name.trim(), email.trim(), password.trim() || undefined);
      setResult({
        success: true,
        message: `Head Admin provisioned successfully.`,
        email: data.user?.email,
        tempPassword: data.user?.tempPassword
      });
      setName(""); setEmail(""); setPassword("");
      fetchHeadAdmins();
    } catch (err) {
      setResult({ success: false, message: err.message || "Provisioning failed. Please try again." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Security</h2>
        <p className="muted">Authority controls, credential management, and Head Admin provisioning.</p>
      </div>

      <Card className="cardPad" style={{ marginBottom: "20px" }}>
        <div className="rowBetween">
          <div>
            <div className="cardTitle">Rotation Policy</div>
            <div className="muted">Enforce credential/key rotation.</div>
          </div>
          <Button onClick={handleRotateKeys} disabled={keyRotating} style={{ background: "linear-gradient(135deg, #ef4444, #dc2626)", border: "none" }}>
            {keyRotating ? "Rotating..." : "Rotate Keys"}
          </Button>
        </div>
        {keyRotationResult && (
          <div style={{
            marginTop: "12px", padding: "10px 14px", borderRadius: "8px",
            background: keyRotationResult.success ? "rgba(34,197,94,0.08)" : "rgba(239,68,68,0.08)",
            border: `1px solid ${keyRotationResult.success ? "rgba(34,197,94,0.2)" : "rgba(239,68,68,0.2)"}`,
            fontSize: "12px", color: keyRotationResult.success ? "#16a34a" : "#dc2626",
            display: "flex", alignItems: "center", gap: "8px"
          }}>
            {keyRotationResult.success ? <Check size={14} /> : <AlertCircle size={14} />}
            {keyRotationResult.message}
          </div>
        )}
      </Card>

      <Card className="cardPad" style={{
        border: "1px solid rgba(168,85,247,0.2)",
        background: "linear-gradient(135deg, rgba(168,85,247,0.04) 0%, rgba(99,102,241,0.04) 100%)",
        boxShadow: "0 8px 32px rgba(168,85,247,0.08)",
        marginBottom: "20px"
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "6px" }}>
          <div style={{
            width: "36px", height: "36px", borderRadius: "10px",
            background: "linear-gradient(135deg, #a855f7, #6366f1)",
            display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0
          }}>
            <UserPlus size={18} color="#fff" />
          </div>
          <div>
            <div className="cardTitle" style={{ margin: 0 }}>Provision Head Admin</div>
            <div className="muted" style={{ fontSize: "12px", marginTop: "2px" }}>
              Exclusively reserved for Super Admin. Head Admins have elevated platform authority.
            </div>
          </div>
        </div>

        <div style={{
          background: "rgba(168,85,247,0.07)", border: "1px solid rgba(168,85,247,0.18)",
          borderRadius: "8px", padding: "10px 14px", fontSize: "12px", color: "#7c3aed",
          fontWeight: "500", marginBottom: "20px", marginTop: "16px",
          display: "flex", alignItems: "center", gap: "8px"
        }}>
          <ShieldCheck size={14} />
          Secured by <code style={{ background: "rgba(168,85,247,0.12)", padding: "1px 5px", borderRadius: "4px" }}>superadminOnly</code> middleware.
        </div>

        <form onSubmit={handleProvision} className="stack">
          {result && (
            <div style={{
              padding: "12px 16px", borderRadius: "10px",
              background: result.success ? "rgba(34,197,94,0.08)" : "rgba(239,68,68,0.08)",
              border: `1px solid ${result.success ? "rgba(34,197,94,0.25)" : "rgba(239,68,68,0.25)"}`,
              display: "flex", flexDirection: "column", gap: "6px"
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: "600", fontSize: "13px", color: result.success ? "#16a34a" : "#dc2626" }}>
                {result.success ? <Check size={15} /> : <AlertCircle size={15} />}
                {result.success ? "Head Admin provisioned successfully!" : result.message}
              </div>
              {result.success && result.tempPassword && (
                <div style={{ fontSize: "12px", color: "#555", marginTop: "4px" }}>
                  <span style={{ fontWeight: "600" }}>Account:</span> {result.email}<br />
                  <span style={{ fontWeight: "600" }}>Temporary Password:</span>{" "}
                  <code style={{ background: "rgba(34,197,94,0.12)", padding: "2px 8px", borderRadius: "5px", fontFamily: "monospace", fontSize: "13px", color: "#15803d" }}>
                    {result.tempPassword}
                  </code>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="label">Full Name *</label>
            <input id="ha-name" className="input" placeholder="e.g. Dr. Amina Malik" value={name}
              onChange={e => setName(e.target.value)} required disabled={loading} style={{ marginTop: "4px" }} />
          </div>

          <div>
            <label className="label">University Email *</label>
            <input id="ha-email" className="input" type="email" placeholder="e.g. dr.amina@nu.edu.pk" value={email}
              onChange={e => setEmail(e.target.value)} required disabled={loading}
              style={{ marginTop: "4px", borderColor: !isEmailValid ? "#ef4444" : "" }} />
            {!isEmailValid && (
              <span className="tiny" style={{ color: "#ef4444", marginTop: "4px", display: "block" }}>
                Must be a valid university email (*@nu.edu.pk).
              </span>
            )}
          </div>

          <div>
            <label className="label">Password <span className="tiny" style={{ color: "var(--muted)", fontWeight: "normal" }}>(leave blank to auto-generate)</span></label>
            <div style={{ position: "relative", marginTop: "4px" }}>
              <input id="ha-password" className="input" type={showPass ? "text" : "password"}
                placeholder="Optional custom password" value={password}
                onChange={e => setPassword(e.target.value)} disabled={loading} style={{ paddingRight: "40px" }} />
              <button type="button" onClick={() => setShowPass(v => !v)}
                style={{ position: "absolute", right: "12px", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "var(--muted)", padding: "0" }} tabIndex={-1}>
                {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "8px" }}>
            <Button type="submit" disabled={loading || !isEmailValid}
              style={{ background: "linear-gradient(135deg, #a855f7, #6366f1)", border: "none", display: "flex", alignItems: "center", gap: "8px", padding: "10px 20px" }}>
              {loading ? <><Loader size={15} style={{ animation: "spin 1s linear infinite" }} /> Provisioning...</> : <><UserPlus size={15} /> Provision Head Admin</>}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="cardPad" style={{ marginBottom: "20px", border: "1px solid rgba(168,85,247,0.15)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "6px" }}>
          <div style={{
            width: "36px", height: "36px", borderRadius: "10px",
            background: "rgba(168,85,247,0.08)", border: "1px solid rgba(168,85,247,0.18)",
            display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0
          }}>
            <Users size={18} color="#a855f7" />
          </div>
          <div>
            <div className="cardTitle" style={{ margin: 0 }}>Active Head Admins</div>
            <div className="muted" style={{ fontSize: "12px", marginTop: "2px" }}>
              Department leaders with high administrative authority.
            </div>
          </div>
        </div>

        <div style={{ marginTop: "20px" }}>
          {loadingHA ? (
            <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "10px 0" }}>
              <Loader size={16} style={{ animation: "spin 1s linear infinite", color: "#a855f7" }} />
              <span style={{ fontSize: "13px", color: "var(--muted)" }}>Fetching Head Admins...</span>
            </div>
          ) : haError ? (
            <div style={{ color: "#ef4444", fontSize: "13px" }}>{haError}</div>
          ) : headAdmins.length === 0 ? (
            <div style={{
              background: "rgba(0,0,0,0.01)", border: "1px dashed rgba(0,0,0,0.06)",
              borderRadius: "8px", padding: "16px", textAlign: "center", fontSize: "13px", color: "var(--muted)"
            }}>
              No Head Admins have been provisioned yet.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid rgba(0,0,0,0.06)", textAlign: "left" }}>
                    <th style={{ padding: "8px", color: "var(--muted)" }}>Name</th>
                    <th style={{ padding: "8px", color: "var(--muted)" }}>Email</th>
                    <th style={{ padding: "8px", color: "var(--muted)" }}>Department</th>
                    <th style={{ padding: "8px", color: "var(--muted)" }}>Status</th>
                    <th style={{ padding: "8px", textAlign: "right", color: "var(--muted)" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {headAdmins.map(ha => (
                    <tr key={ha._id} style={{ borderBottom: "1px solid rgba(0,0,0,0.04)" }}>
                      <td style={{ padding: "8px", fontWeight: "600" }}>{ha.fullName}</td>
                      <td style={{ padding: "8px" }}>{ha.email}</td>
                      <td style={{ padding: "8px" }}>{ha.department}</td>
                      <td style={{ padding: "8px" }}>
                        <Chip tone={ha.isApproved ? "success" : "neutral"}>
                          {ha.isApproved ? "Active" : "Pending"}
                        </Chip>
                      </td>
                      <td style={{ padding: "8px", textAlign: "right" }}>
                        <Button
                          onClick={async () => {
                            if (window.confirm(`Are you sure you want to revoke Head Admin status and delete the account for ${ha.fullName}?`)) {
                              setRevokingId(ha._id);
                              try {
                                await api.superadmin.security.deleteHeadAdmin(ha._id);
                                setHeadAdmins(prev => prev.filter(item => item._id !== ha._id));
                              } catch (err) {
                                alert("Failed to delete Head Admin: " + err.message);
                              } finally {
                                setRevokingId(null);
                              }
                            }
                          }}
                          disabled={revokingId === ha._id}
                          style={{
                            padding: "6px 12px", fontSize: "12px",
                            background: "rgba(239,68,68,0.08)", color: "#dc2626",
                            border: "1px solid rgba(239,68,68,0.18)", borderRadius: "6px"
                          }}
                        >
                          {revokingId === ha._id ? "Revoking..." : "Revoke"}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>

      <Card className="cardPad" style={{ border: "1px solid rgba(239,68,68,0.15)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "6px" }}>
          <div style={{
            width: "36px", height: "36px", borderRadius: "10px",
            background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.18)",
            display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0
          }}>
            <ShieldCheck size={18} color="#ef4444" />
          </div>
          <div>
            <div className="cardTitle" style={{ margin: 0 }}>Locked User Accounts</div>
            <div className="muted" style={{ fontSize: "12px", marginTop: "2px" }}>
              Users who have exceeded maximum login attempts (5) and are temporarily blocked.
            </div>
          </div>
        </div>

        <div style={{ marginTop: "20px" }}>
          {loadingLocked ? (
            <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "10px 0" }}>
              <Loader size={16} style={{ animation: "spin 1s linear infinite", color: "#ef4444" }} />
              <span style={{ fontSize: "13px", color: "var(--muted)" }}>Fetching locked accounts...</span>
            </div>
          ) : lockedError ? (
            <div style={{ color: "#ef4444", fontSize: "13px" }}>{lockedError}</div>
          ) : lockedUsers.length === 0 ? (
            <div style={{
              background: "rgba(0,0,0,0.01)", border: "1px dashed rgba(0,0,0,0.06)",
              borderRadius: "8px", padding: "16px", textAlign: "center", fontSize: "13px", color: "var(--muted)"
            }}>
              No user accounts are currently locked.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid rgba(0,0,0,0.06)", textAlign: "left" }}>
                    <th style={{ padding: "8px", color: "var(--muted)" }}>User</th>
                    <th style={{ padding: "8px", color: "var(--muted)" }}>Role</th>
                    <th style={{ padding: "8px", color: "var(--muted)" }}>Attempts</th>
                    <th style={{ padding: "8px", color: "var(--muted)" }}>Time Remaining</th>
                    <th style={{ padding: "8px", textAlign: "right", color: "var(--muted)" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {lockedUsers.map(u => {
                    const lockedUntilDate = new Date(u.lockUntil);
                    const minRemaining = Math.max(0, Math.ceil((lockedUntilDate - Date.now()) / (60 * 1000)));

                    return (
                      <tr key={u._id} style={{ borderBottom: "1px solid rgba(0,0,0,0.04)" }}>
                        <td style={{ padding: "8px" }}>
                          <div style={{ fontWeight: "600" }}>{u.fullName}</div>
                          <div style={{ fontSize: "11px", color: "var(--muted)" }}>{u.email}</div>
                        </td>
                        <td style={{ padding: "8px" }}>
                          <Chip tone={u.role === "SUPER_ADMIN" ? "danger" : u.role === "ADMIN" ? "info" : "neutral"}>
                            {u.role}
                          </Chip>
                        </td>
                        <td style={{ padding: "8px" }}>{u.loginAttempts} / 5</td>
                        <td style={{ padding: "8px" }}>{minRemaining} mins</td>
                        <td style={{ padding: "8px", textAlign: "right" }}>
                          <Button
                            onClick={() => handleUnlockUser(u._id)}
                            disabled={unlockingId === u._id}
                            style={{
                              padding: "6px 12px", fontSize: "12px",
                              background: "rgba(34,197,94,0.08)", color: "#16a34a",
                              border: "1px solid rgba(34,197,94,0.18)", borderRadius: "6px"
                            }}
                          >
                            {unlockingId === u._id ? "Unlocking..." : "Unlock"}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>
    </>
  );
}

// ─── EXTERNAL COURSES ─────────────────────────────────────────────────────────

const PLATFORM_COLORS = {
  Udemy:    { bg: "rgba(167,119,0,0.10)", border: "rgba(167,119,0,0.25)",  text: "#92600a", dot: "#f5a623" },
  Coursera: { bg: "rgba(0,86,210,0.08)",  border: "rgba(0,86,210,0.20)",   text: "#0059cc", dot: "#0056d2" },
  edX:      { bg: "rgba(2,61,2,0.08)",    border: "rgba(2,61,2,0.20)",     text: "#023602", dot: "#02262b" }
};

function StarRating({ rating }) {
  const filled = Math.round(rating);
  return (
    <span style={{ display: "flex", alignItems: "center", gap: "2px" }}>
      {[1,2,3,4,5].map(i => (
        <Star key={i} size={11} style={{ fill: i <= filled ? "#f59e0b" : "transparent", color: i <= filled ? "#f59e0b" : "#d1d5db" }} />
      ))}
      <span style={{ fontSize: "11px", color: "#888", marginLeft: "4px" }}>{rating > 0 ? rating.toFixed(1) : "N/A"}</span>
    </span>
  );
}

function CourseSkeleton() {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))", gap: "16px" }}>
      {[1,2,3,4,5,6].map(i => (
        <div key={i} style={{ height: "200px", borderRadius: "14px", background: "linear-gradient(90deg, #f0f0f0 25%, #e8e8e8 50%, #f0f0f0 75%)", backgroundSize: "200% 100%", animation: "shimmer 1.4s infinite" }} />
      ))}
      <style>{`@keyframes shimmer { 0%{background-position:200% 0} 100%{background-position:-200% 0} }`}</style>
    </div>
  );
}

function SAExternalCourses() {
  const [courses, setCourses]         = useState([]);
  const [loading, setLoading]         = useState(true);
  const [filter, setFilter]           = useState("All");
  const [searchQ, setSearchQ]         = useState("");
  const [pagination, setPagination]   = useState({ total: 0, totalPages: 1 });
  const [page, setPage]               = useState(1);
  const [error, setError]             = useState(null);

  // Manual course registration form state
  const [mTitle, setMTitle] = useState("");
  const [mPlatform, setMPlatform] = useState("Udemy");
  const [mLink, setMLink] = useState("");
  const [mSkills, setMSkills] = useState("");
  const [mRating, setMRating] = useState("4.5");
  const [mStudents, setMStudents] = useState("100");
  const [mDesc, setMDesc] = useState("");
  const [mLoading, setMLoading] = useState(false);
  const [mResult, setMResult] = useState(null);

  const loadCourses = useCallback(async (activePage = 1, activePlatform = filter, activeSearch = searchQ) => {
    setLoading(true);
    setError(null);
    try {
      const params = { page: activePage, limit: 12 };
      if (activePlatform !== "All") params.platform = activePlatform;
      if (activeSearch.trim())       params.keyword  = activeSearch.trim();
      const data = await api.superadmin.externalCourses.list(params);
      setCourses(data.courses || []);
      setPagination(data.pagination || { total: 0, totalPages: 1 });
    } catch (err) {
      setError(err.message || "Failed to load cached courses.");
    } finally {
      setLoading(false);
    }
  }, [filter, searchQ]);

  useEffect(() => {
    loadCourses(1, filter, searchQ);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreateManualCourse = async (e) => {
    e.preventDefault();
    if (!mTitle.trim() || !mLink.trim()) {
      setMResult({ success: false, message: "Title and enrollment link are required." });
      return;
    }
    setMLoading(true);
    setMResult(null);
    try {
      const skillsArray = mSkills.split(",").map(s => s.trim()).filter(Boolean);
      await api.superadmin.externalCourses.createManual({
        title: mTitle.trim(),
        platform: mPlatform,
        enrollmentLink: mLink.trim(),
        matchedSkills: skillsArray,
        description: mDesc.trim(),
        rating: parseFloat(mRating) || 0,
        numStudents: parseInt(mStudents, 10) || 0
      });
      setMResult({ success: true, message: "Custom course registered successfully!" });
      // Reset form
      setMTitle("");
      setMLink("");
      setMSkills("");
      setMRating("4.5");
      setMStudents("100");
      setMDesc("");
      // Reload courses
      await loadCourses(1, filter, searchQ);
      setPage(1);
    } catch (err) {
      setMResult({ success: false, message: err.message || "Failed to register custom course." });
    } finally {
      setMLoading(false);
    }
  };

  const handleFilterChange = (p) => {
    setFilter(p);
    setPage(1);
    loadCourses(1, p, searchQ);
  };

  const handleSearch = (e) => {
    e.preventDefault();
    setPage(1);
    loadCourses(1, filter, searchQ);
  };

  const handlePageChange = (newPage) => {
    setPage(newPage);
    loadCourses(newPage, filter, searchQ);
  };

  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">External Course Cache</h2>
        <p className="muted">Register and manage custom external courses for student skill mapping overrides.</p>
      </div>

      {/* ── Operations Layout ── */}
      <div style={{ display: "flex", justifyContent: "center", marginBottom: "20px" }}>
        {/* ── Manual Course Form Panel ── */}
        <Card className="cardPad" style={{
          background: "linear-gradient(135deg, rgba(168,85,247,0.04) 0%, rgba(99,102,241,0.04) 100%)",
          border: "1px solid rgba(168,85,247,0.15)",
          margin: 0,
          width: "100%",
          maxWidth: "700px"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "14px" }}>
            <div style={{ width: "32px", height: "32px", borderRadius: "9px", background: "linear-gradient(135deg,#a855f7,#6366f1)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <UserPlus size={16} color="#fff" />
            </div>
            <div>
              <div className="cardTitle" style={{ margin: 0 }}>Register Custom Course</div>
              <div className="muted" style={{ fontSize: "12px" }}>Manually cache external courses for student skill mapping overrides.</div>
            </div>
          </div>

          <form onSubmit={handleCreateManualCourse} className="stack" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {mResult && (
              <div style={{
                padding: "8px 12px", borderRadius: "8px",
                background: mResult.success ? "rgba(34,197,94,0.08)" : "rgba(239,68,68,0.08)",
                border: `1px solid ${mResult.success ? "rgba(34,197,94,0.2)" : "rgba(239,68,68,0.2)"}`,
                color: mResult.success ? "#16a34a" : "#dc2626",
                fontSize: "12px", fontWeight: "500"
              }}>
                {mResult.message}
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "2.2fr 1fr", gap: "8px" }}>
              <div>
                <label className="label" style={{ fontSize: "11px" }}>Course Title *</label>
                <input className="input" placeholder="e.g. Advanced Kubernetes" value={mTitle} onChange={e => setMTitle(e.target.value)} required style={{ height: "36px", fontSize: "12px" }} />
              </div>
              <div>
                <label className="label" style={{ fontSize: "11px" }}>Platform *</label>
                <select value={mPlatform} onChange={e => setMPlatform(e.target.value)} style={{ width: "100%", height: "36px", borderRadius: "8px", border: "1.5px solid rgba(0,0,0,0.12)", background: "var(--background)", color: "var(--foreground)", fontSize: "12px", outline: "none", cursor: "pointer" }}>
                  <option value="Udemy">Udemy</option>
                  <option value="Coursera">Coursera</option>
                  <option value="edX">edX</option>
                </select>
              </div>
            </div>

            <div>
              <label className="label" style={{ fontSize: "11px" }}>Enrollment Link *</label>
              <input className="input" type="url" placeholder="https://..." value={mLink} onChange={e => setMLink(e.target.value)} required style={{ height: "36px", fontSize: "12px" }} />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr", gap: "8px" }}>
              <div style={{ gridColumn: "span 2" }}>
                <label className="label" style={{ fontSize: "11px" }}>Skill Tags (comma separated)</label>
                <input className="input" placeholder="kubernetes, docker" value={mSkills} onChange={e => setMSkills(e.target.value)} style={{ height: "36px", fontSize: "12px" }} />
              </div>
              <div>
                <label className="label" style={{ fontSize: "11px" }}>Rating (0-5)</label>
                <input className="input" type="number" step="0.1" min="0" max="5" value={mRating} onChange={e => setMRating(e.target.value)} style={{ height: "36px", fontSize: "12px" }} />
              </div>
            </div>

            <div>
              <label className="label" style={{ fontSize: "11px" }}>Course Description</label>
              <textarea className="input" placeholder="Briefly describe what competencies this course provides..." value={mDesc} onChange={e => setMDesc(e.target.value)} style={{ height: "54px", fontSize: "12px", resize: "none", paddingTop: "6px" }} />
            </div>

            <Button type="submit" disabled={mLoading} style={{ background: "linear-gradient(135deg,#a855f7,#6366f1)", border: "none", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", height: "36px", fontSize: "12px" }}>
              {mLoading ? <><Loader size={12} className="animate-spin" /> Registering...</> : <><UserPlus size={12} /> Add Course to Cache</>}
            </Button>
          </form>
        </Card>
      </div>

      {/* ── Filters + Search ── */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "16px" }}>
        {/* Platform pills */}
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {["All", "Udemy", "Coursera"].map(p => (
            <button
              key={p}
              id={`filter-${p.toLowerCase()}`}
              onClick={() => handleFilterChange(p)}
              style={{
                padding: "6px 16px", borderRadius: "20px", fontSize: "12px", fontWeight: "600", cursor: "pointer",
                border: filter === p ? "1.5px solid #6366f1" : "1.5px solid rgba(0,0,0,0.12)",
                background: filter === p ? "rgba(99,102,241,0.1)" : "rgba(0,0,0,0.03)",
                color: filter === p ? "#4f46e5" : "#555",
                transition: "all 0.15s"
              }}
            >{p}</button>
          ))}
        </div>

        {/* Keyword search */}
        <form onSubmit={handleSearch} style={{ display: "flex", gap: "8px" }}>
          <div style={{ position: "relative" }}>
            <Search size={14} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#999" }} />
            <input
              id="search-courses"
              className="input"
              value={searchQ}
              onChange={e => setSearchQ(e.target.value)}
              placeholder="Search courses..."
              style={{ paddingLeft: "30px", height: "36px", fontSize: "13px" }}
            />
          </div>
          <Button type="submit" variant="outline" style={{ height: "36px", display: "flex", alignItems: "center", gap: "6px" }}>
            <Filter size={13} /> Filter
          </Button>
        </form>
      </div>

      {/* ── Course Grid ── */}
      {error && (
        <div style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)", borderRadius: "10px", padding: "12px 16px", color: "#dc2626", marginBottom: "16px" }}>
          <AlertCircle size={14} style={{ verticalAlign: "middle", marginRight: "6px" }} />{error}
        </div>
      )}

      {loading ? (
        <CourseSkeleton />
      ) : courses.length === 0 ? (
        <div style={{ textAlign: "center", padding: "60px 20px", color: "#888" }}>
          <BookOpen size={40} style={{ opacity: 0.25, marginBottom: "12px" }} />
          <div style={{ fontWeight: "600", fontSize: "15px", marginBottom: "6px" }}>No courses cached yet</div>
          <div style={{ fontSize: "13px" }}>Use the form above to register custom courses.</div>
        </div>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))", gap: "16px" }}>
            {courses.map(course => (
              <CourseCard key={course._id} course={course} />
            ))}
          </div>

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "8px", marginTop: "24px" }}>
              <Button variant="outline" disabled={page <= 1} onClick={() => handlePageChange(page - 1)} style={{ padding: "6px 14px" }}>← Prev</Button>
              <span style={{ fontSize: "13px", color: "#666" }}>Page {page} of {pagination.totalPages} ({pagination.total} courses)</span>
              <Button variant="outline" disabled={page >= pagination.totalPages} onClick={() => handlePageChange(page + 1)} style={{ padding: "6px 14px" }}>Next →</Button>
            </div>
          )}
        </>
      )}
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </>
  );
}

function CourseCard({ course }) {
  const pal = PLATFORM_COLORS[course.platform] || PLATFORM_COLORS.Udemy;
  const desc = course.description
    ? course.description.length > 110
      ? course.description.slice(0, 110) + "…"
      : course.description
    : "No description available.";

  return (
    <Card className="cardPad hoverLift" style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "16px" }}>
      {/* Platform badge + title */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
        <div style={{
          fontSize: "10px", fontWeight: "700", letterSpacing: "0.5px",
          background: pal.bg, border: `1px solid ${pal.border}`, color: pal.text,
          borderRadius: "6px", padding: "2px 8px", whiteSpace: "nowrap", flexShrink: 0
        }}>
          <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: pal.dot, display: "inline-block", marginRight: "5px", verticalAlign: "middle" }} />
          {course.platform}
        </div>
        {course.rating > 0 && <StarRating rating={course.rating} />}
      </div>

      <div className="cardTitle" style={{ fontSize: "14px", lineHeight: "1.35", margin: 0 }}>
        {course.title}
      </div>

      <div className="muted" style={{ fontSize: "12px", lineHeight: "1.55", flex: 1 }}>{desc}</div>

      {/* Skills */}
      {course.matchedSkills && course.matchedSkills.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
          {course.matchedSkills.slice(0, 4).map(s => (
            <span key={s} style={{ fontSize: "10px", background: "rgba(99,102,241,0.08)", color: "#6366f1", border: "1px solid rgba(99,102,241,0.2)", borderRadius: "4px", padding: "1px 6px" }}>{s}</span>
          ))}
        </div>
      )}

      {/* Footer */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "4px" }}>
        {course.numStudents > 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: "4px", color: "#888", fontSize: "11px" }}>
            <Users size={11} /> {course.numStudents >= 1000 ? `${(course.numStudents / 1000).toFixed(0)}K` : course.numStudents}
          </div>
        )}
        <a
          href={course.enrollmentLink}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "flex", alignItems: "center", gap: "5px", fontSize: "12px", fontWeight: "600",
            color: "#6366f1", textDecoration: "none", marginLeft: "auto",
            padding: "4px 10px", border: "1px solid rgba(99,102,241,0.3)", borderRadius: "7px",
            transition: "all 0.15s"
          }}
        >
          Enroll <ExternalLink size={11} />
        </a>
      </div>
    </Card>
  );
}

// ─── AUDIT ────────────────────────────────────────────────────────────────────

function SAAudit() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");

  const fetchLogs = useCallback(async (search = "") => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.superadmin.getAuditLogs(search);
      setLogs(data || []);
    } catch (err) {
      setError(err.message || "Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      fetchLogs(searchQuery);
    }, 400); // 400ms debounce
    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery, fetchLogs]);

  const formatTime = (isoString) => {
    if (!isoString) return "—";
    try {
      const date = new Date(isoString);
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    } catch (e) {
      return "—";
    }
  };

  const getRoleChip = (role) => {
    let tone = "neutral";
    if (role === "SUPER_ADMIN") tone = "danger";
    else if (role === "ADMIN") tone = "info";
    else if (role === "COUNSELOR") tone = "success";
    return <Chip tone={tone}>{role}</Chip>;
  };

  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Audit Log</h2>
        <p className="muted">Track system operations and compliance events in real-time.</p>
      </div>
      <Card className="cardPad">
        {error && (
          <div style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)", borderRadius: "10px", padding: "12px 16px", color: "#dc2626", marginBottom: "16px" }}>
            <AlertCircle size={14} style={{ verticalAlign: "middle", marginRight: "6px" }} />{error}
          </div>
        )}

        {/* Search input box */}
        <div style={{ position: "relative", marginBottom: "20px", maxWidth: "400px" }}>
          <Search size={14} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#999" }} />
          <input
            id="search-audits"
            className="input"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search audits by actor, role, or event..."
            style={{ paddingLeft: "30px", height: "36px", fontSize: "13px" }}
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              style={{
                position: "absolute", right: "10px", top: "50%", transform: "translateY(-50%)",
                background: "none", border: "none", cursor: "pointer", color: "#999", padding: 0
              }}
            >
              <X size={14} />
            </button>
          )}
        </div>

        {loading ? (
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", padding: "40px 0" }}>
            <Loader size={24} style={{ animation: "spin 1s linear infinite", color: "#6366f1" }} />
            <span style={{ marginLeft: "10px", color: "#666", fontSize: "14px" }}>Loading audit logs...</span>
          </div>
        ) : logs.length === 0 ? (
          <div style={{ textAlign: "center", padding: "40px 20px", color: "#888" }}>
            <FileText size={40} style={{ opacity: 0.25, marginBottom: "12px" }} />
            <div style={{ fontWeight: "600", fontSize: "15px" }}>No audit events found</div>
          </div>
        ) : (
          <div className="table">
            <div className="tr th" style={{ gridTemplateColumns: "1.2fr 1.5fr 3fr" }}>
              <div>Time</div><div>Actor</div><div>Event</div>
            </div>
            {logs.map((log) => (
              <div key={log._id} className="tr" style={{ gridTemplateColumns: "1.2fr 1.5fr 3fr" }}>
                <div className="muted" title={new Date(log.createdAt).toLocaleString()}>
                  {formatTime(log.createdAt)}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                  {getRoleChip(log.actorRole)}
                  {log.actorRef && (
                    <span style={{ fontSize: "10px", color: "#888" }} title={log.actorRef.email}>
                      {log.actorRef.fullName}
                    </span>
                  )}
                </div>
                <div className="b">{log.eventDescription}</div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}

// ─── SYSTEM ───────────────────────────────────────────────────────────────────

function SASystem() {
  const [flags, setFlags] = useState({
    AI_CHAT: true,
    ASSESSMENT_LAB: true,
    EXTERNAL_COURSES: true,
    PAYMENTS: false
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [updating, setUpdating] = useState(null);

  useEffect(() => {
    const fetchFlags = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await api.superadmin.system.getFlags();
        setFlags(data);
      } catch (err) {
        setError(err.message || "Failed to load system feature flags.");
      } finally {
        setLoading(false);
      }
    };
    fetchFlags();
  }, []);

  const handleToggle = async (flagName) => {
    setUpdating(flagName);
    setError(null);
    try {
      const updatedValue = !flags[flagName];
      const data = await api.superadmin.system.updateFlags({ [flagName]: updatedValue });
      setFlags(data.flags);
    } catch (err) {
      setError(err.message || `Failed to update ${flagName} feature flag.`);
    } finally {
      setUpdating(null);
    }
  };

  const flagDescriptions = {
    AI_CHAT: "Enables students to access the AI career advisor chat interface powered by Gemini.",
    ASSESSMENT_LAB: "Enables skills assessment routing and coding challenges for student gap verification.",
    EXTERNAL_COURSES: "Allows students to view external Udemy, Coursera, and edX fallback recommendations.",
    PAYMENTS: "Controls monetization and payment gateway access parameters across student accounts."
  };

  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">System Configuration</h2>
        <p className="muted">Manage environment parameters, toggle runtime feature flags, and update system state.</p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(350px, 1fr))", gap: "20px" }}>
        <Card className="cardPad" style={{ border: "1px solid rgba(168,85,247,0.15)", background: "linear-gradient(135deg, rgba(168,85,247,0.02) 0%, rgba(99,102,241,0.02) 100%)" }}>
          <div className="cardTitle" style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "20px" }}>
            <Settings2 size={18} color="#a855f7" />
            <span>Feature Flags</span>
          </div>

          {error && (
            <div style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)", borderRadius: "10px", padding: "12px 16px", color: "#dc2626", marginBottom: "16px", fontSize: "13px" }}>
              <AlertCircle size={14} style={{ verticalAlign: "middle", marginRight: "6px" }} />{error}
            </div>
          )}

          {loading ? (
            <div style={{ display: "flex", justifyContent: "center", alignItems: "center", padding: "40px 0" }}>
              <Loader size={24} style={{ animation: "spin 1s linear infinite", color: "#6366f1" }} />
              <span style={{ marginLeft: "10px", color: "#666", fontSize: "14px" }}>Loading feature flags...</span>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {Object.keys(flags).map((flagName) => {
                const isActive = flags[flagName];
                const isToggling = updating === flagName;

                return (
                  <div key={flagName} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px", border: "1px solid rgba(0,0,0,0.06)", borderRadius: "10px", background: "var(--background)", transition: "all 0.2s" }}>
                    <div style={{ flex: 1, paddingRight: "16px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span style={{ fontWeight: "700", fontSize: "14px" }}>{flagName}</span>
                        <Chip tone={isActive ? "success" : "neutral"}>{isActive ? "ON" : "OFF"}</Chip>
                      </div>
                      <p className="muted" style={{ fontSize: "12px", marginTop: "4px", marginBottom: 0, lineHeight: "1.4" }}>
                        {flagDescriptions[flagName] || "System feature flag toggle."}
                      </p>
                    </div>

                    <button
                      onClick={() => !isToggling && handleToggle(flagName)}
                      disabled={isToggling}
                      style={{
                        background: "none", border: "none", cursor: isToggling ? "not-allowed" : "pointer",
                        color: isActive ? "#6366f1" : "#d1d5db", padding: 0, display: "flex", alignItems: "center",
                        transition: "color 0.15s"
                      }}
                    >
                      {isToggling ? (
                        <Loader size={28} style={{ animation: "spin 1s linear infinite", color: "#a855f7" }} />
                      ) : isActive ? (
                        <ToggleRight size={38} />
                      ) : (
                        <ToggleLeft size={38} />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="cardPad">
          <div className="cardTitle" style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "16px" }}>
            <Activity size={18} color="#6366f1" />
            <span>Environment Environment Stats</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid rgba(0,0,0,0.06)", paddingBottom: "8px" }}>
              <span className="muted" style={{ fontSize: "13px" }}>Runtime Environment</span>
              <span style={{ fontWeight: "600", fontSize: "13px", color: "#6366f1" }}>production-grade</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid rgba(0,0,0,0.06)", paddingBottom: "8px" }}>
              <span className="muted" style={{ fontSize: "13px" }}>Memory Caching Layer</span>
              <span style={{ fontWeight: "600", fontSize: "13px", color: "#10b981" }}>Active (In-Memory)</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid rgba(0,0,0,0.06)", paddingBottom: "8px" }}>
              <span className="muted" style={{ fontSize: "13px" }}>Platform Engine</span>
              <span style={{ fontWeight: "600", fontSize: "13px" }}>Node.js / Express</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="muted" style={{ fontSize: "13px" }}>Database Gateway</span>
              <span style={{ fontWeight: "600", fontSize: "13px" }}>Mongoose / MongoDB</span>
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}