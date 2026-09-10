import React, { useMemo, useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { BarChart3, Users, Shield, Bell, BookOpen, Plus, Trash2, Edit, Tags, Upload, FileText, X } from "lucide-react";
import { Button, Card, Chip, Page, Shell, IconButton, Skeleton, Spinner } from "../ui";
import { api } from "../services/api";
import { motion, AnimatePresence } from "framer-motion";
import AdminOverview from "../components/Admin/AdminOverview";
import AdminAlerts from "../components/Admin/AdminAlerts";

export default function Admin() {
  const { view } = useParams();
  const current = view || "overview";

  const navItems = useMemo(
    () => [
      { to: "/admin/overview", label: "Overview", icon: <BarChart3 size={18} /> },
      { to: "/admin/users", label: "Users", icon: <Users size={18} /> },
      { to: "/admin/courses", label: "Courses & Domains", icon: <BookOpen size={18} /> },
      { to: "/admin/alerts", label: "Alerts", icon: <Bell size={18} /> },
      { to: "/admin/policy", label: "Policy", icon: <Shield size={18} /> },
    ],
    []
  );

  return (
    <Shell accent="slate" brandSub="Admin" title="Admin Console" navItems={navItems}>
      <Page>
        {current === "overview" && <AdminOverview />}
        {current === "users" && <AdminUsers />}
        {current === "courses" && <AdminCoursesAndDomains />}
        {current === "alerts" && <AdminAlerts />}
        {current === "policy" && <AdminPolicy />}
      </Page>
    </Shell>
  );
}

function AdminUsers() {
  const [activeTab, setActiveTab] = useState("active");
  const [activeUsers, setActiveUsers] = useState([]);
  const [pendingUsers, setPendingUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState("create"); // "create" | "edit"
  const [modalTab, setModalTab] = useState("single"); // "single" | "csv"
  
  // Single/Edit User Form State
  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formRole, setFormRole] = useState("STUDENT");
  const [editingUserId, setEditingUserId] = useState(null);

  // CSV State
  const [csvFile, setCsvFile] = useState(null);
  const [csvImportRole, setCsvImportRole] = useState("ALL");

  // Current user context (determines permission tiers in the UI)
  const [currentUser, setCurrentUser] = useState(null);
  const isHeadAdmin = currentUser?.isHeadAdmin === true || currentUser?.role === "SUPER_ADMIN";

  // Action status feedback
  const [actionError, setActionError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);
  const [saving, setSaving] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [activeList, pendingList, selfUser] = await Promise.all([
        api.admin.users.active(),
        api.admin.users.pending(),
        api.auth.getSelf().catch(() => null)
      ]);
      setActiveUsers(activeList);
      setPendingUsers(pendingList);
      if (selfUser) setCurrentUser(selfUser);
    } catch (err) {
      setError(err.message || "Failed to load users directory");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteUser = async (id) => {
    if (!window.confirm("Are you sure you want to delete this user profile?")) return;
    try {
      await api.admin.users.delete(id);
      fetchData();
    } catch (err) {
      setError(err.message || "Failed to delete user.");
    }
  };

  const handleDownloadCSV = (users, filename) => {
    if (filename.includes("admin") && !isHeadAdmin) {
      toast.error("Forbidden: Only Head Admin accounts can export administrative account CSVs.");
      return;
    }

    let csvContent = "name,email,role,password\n";
    users.forEach(u => {
      const name = u.fullName ? u.fullName.replace(/"/g, '""') : "";
      const email = u.email || "";
      const role = u.role === "ADMIN" ? (u.isHeadAdmin ? "HEAD ADMIN" : "ADMIN") : u.role;
      const password = u.tempPassword || "password123";
      csvContent += `"${name}","${email}","${role}","${password}"\n`;
    });
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    fetchData();
    // Fetch current user to determine role/hierarchy gating in the UI
    api.auth.getSelf().then(u => setCurrentUser(u)).catch(() => {});
  }, []);

  const handleOpenCreateModal = () => {
    setModalMode("create");
    setModalTab("single");
    setFormName("");
    setFormEmail("");
    setFormRole("STUDENT");
    setCsvImportRole("ALL");
    setCsvFile(null);
    setActionError(null);
    setActionSuccess(null);
    setModalOpen(true);
  };

  const handleOpenImportModal = (role) => {
    setModalMode("create");
    setModalTab("csv");
    setCsvImportRole(role);
    setCsvFile(null);
    setActionError(null);
    setActionSuccess(null);
    setModalOpen(true);
  };

  const handleOpenEditModal = (user) => {
    setModalMode("edit");
    setModalTab("single");
    setEditingUserId(user._id);
    setFormName(user.fullName);
    setFormEmail(user.email);
    setFormRole(user.role);
    setActionError(null);
    setActionSuccess(null);
    setModalOpen(true);
  };

  const emailRegex = /^[a-zA-Z0-9._%+-]+@nu\.edu\.pk$/;
  const isEmailValid = !formEmail || emailRegex.test(formEmail);

  const handleCreateOrUpdate = async (e) => {
    e.preventDefault();
    if (!formName || !formEmail || !formRole) {
      setActionError("All fields are required.");
      return;
    }

    if (!emailRegex.test(formEmail)) {
      setActionError("University Domain Required (*@nu.edu.pk)");
      return;
    }

    setSaving(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      if (modalMode === "create") {
        await api.admin.users.create({
          name: formName,
          email: formEmail,
          role: formRole
        });
        setActionSuccess("User provisioned successfully! Welcome credentials logged to console.");
      } else {
        await api.admin.users.update(editingUserId, {
          fullName: formName,
          email: formEmail,
          role: formRole
        });
        setActionSuccess("User updated successfully!");
      }
      fetchData();
      setTimeout(() => setModalOpen(false), 1500);
    } catch (err) {
      setActionError(err.message || "Operation failed");
    } finally {
      setSaving(false);
    }
  };

  const handleCsvSubmit = async (e) => {
    e.preventDefault();
    if (!csvFile) {
      setActionError("Please select a CSV file.");
      return;
    }

    setSaving(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const formData = new FormData();
      formData.append("file", csvFile);
      if (csvImportRole !== "ALL") {
        formData.append("role", csvImportRole);
      }

      const res = await api.admin.users.bulkImport(formData);
      setActionSuccess(res.message || "CSV batch imported successfully!");
      fetchData();
      setTimeout(() => setModalOpen(false), 2000);
    } catch (err) {
      setActionError(err.message || "CSV processing failed");
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (id) => {
    try {
      await api.admin.users.approve(id);
      fetchData();
    } catch (err) {
      alert("Approve failed: " + err.message);
    }
  };

  const handleReject = async (id) => {
    if (window.confirm("Are you sure you want to reject this registration request?")) {
      try {
        await api.admin.users.reject(id);
        fetchData();
      } catch (err) {
        alert("Reject failed: " + err.message);
      }
    }
  };

  return (
    <>
      <div className="pageHeader rowBetween">
        <div>
          <h2 className="h2">User Management</h2>
          <p className="muted">Verify registrations, provision accounts, and manage active university profiles.</p>
        </div>
        <Button onClick={handleOpenCreateModal} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <Plus size={18} />
          Create User
        </Button>
      </div>

      {error && <div className="card text-danger" style={{ padding: "16px", marginBottom: "16px" }}>{error}</div>}

      <Card className="cardPad stack">
        {/* Tab Selectors */}
        <div style={{ display: "flex", gap: "16px", borderBottom: "1px solid var(--line)", paddingBottom: "12px" }}>
          <button 
            onClick={() => setActiveTab("active")}
            style={{
              background: "transparent",
              border: "none",
              fontWeight: activeTab === "active" ? "bold" : "normal",
              color: activeTab === "active" ? "var(--brand)" : "var(--muted)",
              borderBottom: activeTab === "active" ? "2px solid var(--brand)" : "none",
              paddingBottom: "8px",
              cursor: "pointer"
            }}
          >
            Active Directory ({activeUsers.length})
          </button>
          <button 
            onClick={() => setActiveTab("pending")}
            style={{
              background: "transparent",
              border: "none",
              fontWeight: activeTab === "pending" ? "bold" : "normal",
              color: activeTab === "pending" ? "var(--brand)" : "var(--muted)",
              borderBottom: activeTab === "pending" ? "2px solid var(--brand)" : "none",
              paddingBottom: "8px",
              cursor: "pointer"
            }}
          >
            Pending Approvals ({pendingUsers.length})
          </button>
        </div>

        {loading ? (
          <div style={{ padding: "20px" }}>
            <Skeleton height="60px" style={{ marginBottom: "10px" }} />
            <Skeleton height="60px" style={{ marginBottom: "10px" }} />
            <Skeleton height="60px" />
          </div>
        ) : activeTab === "active" ? (
          activeUsers.length === 0 ? (
            <div className="muted" style={{ padding: "20px", textAlign: "center" }}>No active users found.</div>
          ) : (
            (() => {
              const admins = activeUsers.filter(u => u.role === "ADMIN");
              const counselors = activeUsers.filter(u => u.role === "COUNSELOR");
              const students = activeUsers.filter(u => u.role === "STUDENT");

              return (
                <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
                  {/* Admins Table */}
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                      <h3 style={{ fontSize: "16px", fontWeight: "600", color: "var(--foreground)" }}>Admins Directory ({admins.length})</h3>
                      {admins.length > 0 && isHeadAdmin && (
                        <Button 
                          onClick={() => handleDownloadCSV(admins, "admins_directory.csv")}
                          style={{ padding: "6px 14px", fontSize: "12px", background: "var(--brand)", color: "white", border: "none" }}
                        >
                          Export Admins CSV
                        </Button>
                      )}
                    </div>
                    {admins.length === 0 ? (
                      <div className="muted" style={{ padding: "16px", textAlign: "center", border: "1px dashed #ccc", borderRadius: "6px" }}>No active admin profiles.</div>
                    ) : (
                      <div className="table">
                        <div className="tr th" style={{ gridTemplateColumns: "1.2fr 1fr 1.5fr 1.2fr 1.1fr" }}>
                          <div>Name</div><div>Role</div><div>Email</div><div>Password</div><div>Action</div>
                        </div>
                        {admins.map((u) => (
                          <div key={u._id} className="tr" style={{ gridTemplateColumns: "1.2fr 1fr 1.5fr 1.2fr 1.1fr" }}>
                            <div className="b">{u.fullName}</div>
                            <div>
                              <Chip tone="brand">
                                {u.isHeadAdmin ? "HEAD ADMIN" : "ADMIN"}
                              </Chip>
                            </div>
                            <div className="muted">{u.email}</div>
                            <div className="muted" style={{ fontFamily: "monospace", fontSize: "12px" }}>{u.tempPassword || "password123"}</div>
                            <div style={{ display: "flex", gap: "6px" }}>
                              <Button variant="outline" onClick={() => handleOpenEditModal(u)} style={{ padding: "4px 10px", fontSize: "11px" }}>
                                Edit
                              </Button>
                              <Button 
                                onClick={() => handleDeleteUser(u._id)} 
                                style={{ padding: "4px 10px", fontSize: "11px", background: "#ef4444", color: "white", border: "none" }}
                              >
                                Delete
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Counselors Table */}
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                      <h3 style={{ fontSize: "16px", fontWeight: "600", color: "var(--foreground)" }}>Counselors Directory ({counselors.length})</h3>
                      {counselors.length > 0 && (
                        <Button 
                          onClick={() => handleDownloadCSV(counselors, "counselors_directory.csv")}
                          style={{ padding: "6px 14px", fontSize: "12px", background: "var(--brand)", color: "white", border: "none" }}
                        >
                          Export Counselors CSV
                        </Button>
                      )}
                    </div>
                    {counselors.length === 0 ? (
                      <div className="muted" style={{ padding: "16px", textAlign: "center", border: "1px dashed #ccc", borderRadius: "6px" }}>No active counselor profiles.</div>
                    ) : (
                      <div className="table">
                        <div className="tr th" style={{ gridTemplateColumns: "1.2fr 1fr 1.5fr 1.2fr 1.1fr" }}>
                          <div>Name</div><div>Role</div><div>Email</div><div>Password</div><div>Action</div>
                        </div>
                        {counselors.map((u) => (
                          <div key={u._id} className="tr" style={{ gridTemplateColumns: "1.2fr 1fr 1.5fr 1.2fr 1.1fr" }}>
                            <div className="b">{u.fullName}</div>
                            <div>
                              <Chip tone="info">COUNSELOR</Chip>
                            </div>
                            <div className="muted">{u.email}</div>
                            <div className="muted" style={{ fontFamily: "monospace", fontSize: "12px" }}>{u.tempPassword || "password123"}</div>
                            <div style={{ display: "flex", gap: "6px" }}>
                              <Button variant="outline" onClick={() => handleOpenEditModal(u)} style={{ padding: "4px 10px", fontSize: "11px" }}>
                                Edit
                              </Button>
                              <Button 
                                onClick={() => handleDeleteUser(u._id)} 
                                style={{ padding: "4px 10px", fontSize: "11px", background: "#ef4444", color: "white", border: "none" }}
                              >
                                Delete
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Students Table */}
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                      <h3 style={{ fontSize: "16px", fontWeight: "600", color: "var(--foreground)" }}>Students Directory ({students.length})</h3>
                      {students.length > 0 && (
                        <Button 
                          onClick={() => handleDownloadCSV(students, "students_directory.csv")}
                          style={{ padding: "6px 14px", fontSize: "12px", background: "var(--brand)", color: "white", border: "none" }}
                        >
                          Export Students CSV
                        </Button>
                      )}
                    </div>
                    {students.length === 0 ? (
                      <div className="muted" style={{ padding: "16px", textAlign: "center", border: "1px dashed #ccc", borderRadius: "6px" }}>No active student profiles.</div>
                    ) : (
                      <div className="table">
                        <div className="tr th" style={{ gridTemplateColumns: "1.2fr 1fr 1.5fr 1.2fr 1.1fr" }}>
                          <div>Name</div><div>Role</div><div>Email</div><div>Password</div><div>Action</div>
                        </div>
                        {students.map((u) => (
                          <div key={u._id} className="tr" style={{ gridTemplateColumns: "1.2fr 1fr 1.5fr 1.2fr 1.1fr" }}>
                            <div className="b">{u.fullName}</div>
                            <div>
                              <Chip tone="neutral">STUDENT</Chip>
                            </div>
                            <div className="muted">{u.email}</div>
                            <div className="muted" style={{ fontFamily: "monospace", fontSize: "12px" }}>{u.tempPassword || "password123"}</div>
                            <div style={{ display: "flex", gap: "6px" }}>
                              <Button variant="outline" onClick={() => handleOpenEditModal(u)} style={{ padding: "4px 10px", fontSize: "11px" }}>
                                Edit
                              </Button>
                              <Button 
                                onClick={() => handleDeleteUser(u._id)} 
                                style={{ padding: "4px 10px", fontSize: "11px", background: "#ef4444", color: "white", border: "none" }}
                              >
                                Delete
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()
          )
        ) : (
          pendingUsers.length === 0 ? (
            <div className="muted" style={{ padding: "20px", textAlign: "center" }}>No pending requests.</div>
          ) : (
            <div className="table">
              <div className="tr th" style={{ gridTemplateColumns: "1.5fr 1fr 1.8fr 1.2fr" }}>
                <div>Name</div><div>Role</div><div>Email</div><div>Action</div>
              </div>
              {pendingUsers.map((u) => (
                <div key={u._id} className="tr" style={{ gridTemplateColumns: "1.5fr 1fr 1.8fr 1.2fr" }}>
                  <div className="b">{u.fullName}</div>
                  <div>
                    <Chip tone="neutral">
                      {u.role === "ADMIN" ? (u.isHeadAdmin ? "HEAD ADMIN" : "ADMIN") : u.role}
                    </Chip>
                  </div>
                  <div className="muted">{u.email}</div>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <Button 
                      onClick={() => handleApprove(u._id)} 
                      style={{ background: "#22c55e", color: "white", padding: "4px 10px", fontSize: "12px", border: "none" }}
                    >
                      Approve
                    </Button>
                    <Button 
                      onClick={() => handleReject(u._id)} 
                      style={{ background: "#ef4444", color: "white", padding: "4px 10px", fontSize: "12px", border: "none" }}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )
        )}
      </Card>

      {/* --- CREATE/EDIT USER MODAL (TAILWIND GLASSMORPHIC) --- */}
      <AnimatePresence>
        {modalOpen && (
          <div style={{ position: "fixed", inset: 0, zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: "20px" }}>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setModalOpen(false)}
              style={{ position: "absolute", inset: 0, background: "rgba(15,23,42,0.4)", backdropFilter: "blur(4px)" }}
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="card"
              style={{ position: "relative", zIndex: 10, width: "100%", maxWidth: "550px", background: "white", boxShadow: "0 25px 50px -12px rgba(0,0,0,0.25)" }}
            >
              {/* Header */}
              <div className="rowBetween" style={{ padding: "16px 20px", borderBottom: "1px solid var(--line)" }}>
                <div style={{ fontWeight: "bold", fontSize: "18px" }}>
                  {modalMode === "create" ? "Create New Profile" : "Edit User Account"}
                </div>
                <button onClick={() => setModalOpen(false)} style={{ border: "none", background: "transparent", cursor: "pointer" }}>
                  <X size={20} />
                </button>
              </div>

              {/* CSV/Single Tabs (Only during create mode) */}
              {modalMode === "create" && (
                <div style={{ display: "flex", borderBottom: "1px solid var(--line)" }}>
                  <button
                    onClick={() => setModalTab("single")}
                    style={{
                      flex: 1,
                      padding: "12px",
                      background: "transparent",
                      border: "none",
                      borderBottom: modalTab === "single" ? "2px solid var(--brand)" : "none",
                      fontWeight: modalTab === "single" ? "bold" : "normal",
                      color: modalTab === "single" ? "var(--brand)" : "var(--muted)",
                      cursor: "pointer"
                    }}
                  >
                    Single Account
                  </button>
                  <button
                    onClick={() => setModalTab("csv")}
                    style={{
                      flex: 1,
                      padding: "12px",
                      background: "transparent",
                      border: "none",
                      borderBottom: modalTab === "csv" ? "2px solid var(--brand)" : "none",
                      fontWeight: modalTab === "csv" ? "bold" : "normal",
                      color: modalTab === "csv" ? "var(--brand)" : "var(--muted)",
                      cursor: "pointer"
                    }}
                  >
                    CSV Bulk Upload
                  </button>
                </div>
              )}

              {/* Feedback messages */}
              <div style={{ padding: "16px 20px 0 20px" }}>
                {actionError && <div className="card text-danger" style={{ padding: "10px", background: "#fef2f2" }}>{actionError}</div>}
                {actionSuccess && <div className="card text-brand" style={{ padding: "10px", background: "#f0fdf4" }}>{actionSuccess}</div>}
              </div>

              {modalTab === "single" || modalMode === "edit" ? (
                <form onSubmit={handleCreateOrUpdate} style={{ padding: "20px" }} className="stack">
                  <div>
                    <label className="label">Full Name *</label>
                    <input 
                      className="input"
                      placeholder="e.g. Ali Ahmed"
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      onFocus={(e) => e.target.select()}
                      required
                      maxLength={50}
                      style={{ marginTop: "4px" }}
                    />
                  </div>
                  <div>
                    <label className="label">University Email Address *</label>
                    <input 
                      className="input"
                      placeholder="e.g. ali@nu.edu.pk"
                      value={formEmail}
                      onChange={(e) => setFormEmail(e.target.value)}
                      onFocus={(e) => e.target.select()}
                      required
                      maxLength={100}
                      style={{ marginTop: "4px", borderColor: !isEmailValid ? "#ef4444" : "" }}
                    />
                    {!isEmailValid && (
                      <span className="tiny text-danger" style={{ marginTop: "4px", display: "block" }}>
                        Institutional email required (*@nu.edu.pk)
                      </span>
                    )}
                  </div>
                  <div>
                    <label className="label">Account Role *</label>
                    <select
                      className="input"
                      value={formRole}
                      onChange={(e) => setFormRole(e.target.value)}
                      style={{ width: "100%", padding: "10px", marginTop: "4px" }}
                    >
                      <option value="STUDENT">Student</option>
                      <option value="COUNSELOR">Counselor</option>
                      {isHeadAdmin && <option value="ADMIN">Admin (Standard)</option>}
                    </select>
                    {!isHeadAdmin && (
                      <span className="tiny" style={{ color: "var(--muted)", marginTop: "4px", display: "block" }}>
                        Only Head Admins can provision Admin accounts.
                      </span>
                    )}
                  </div>

                  <div className="rowEnd" style={{ gap: "12px", marginTop: "16px" }}>
                    <Button type="button" variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={saving || !isEmailValid}>
                      {saving ? "Processing..." : modalMode === "create" ? "Create User" : "Save Changes"}
                    </Button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleCsvSubmit} style={{ padding: "20px" }} className="stack">
                  <div style={{ marginBottom: "12px" }}>
                    <label className="label" style={{ fontWeight: "600", fontSize: "13px" }}>Import Target Role *</label>
                    <select
                      className="input"
                      value={csvImportRole}
                      onChange={(e) => setCsvImportRole(e.target.value)}
                      style={{ width: "100%", padding: "10px", marginTop: "4px" }}
                    >
                      {isHeadAdmin && <option value="ALL">Mixed Roles (specified in &apos;role&apos; column of CSV)</option>}
                      <option value="STUDENT">Students Only (no &apos;role&apos; column required)</option>
                      <option value="COUNSELOR">Counselors Only (no &apos;role&apos; column required)</option>
                      {isHeadAdmin && <option value="ADMIN">Admins Only (no &apos;role&apos; column required)</option>}
                    </select>
                    {!isHeadAdmin && (
                      <span className="tiny" style={{ color: "var(--muted)", marginTop: "4px", display: "block" }}>
                        Head Admin privilege required to import Admin accounts.
                      </span>
                    )}
                  </div>

                  <div style={{
                    border: "2px dashed var(--line)",
                    padding: "32px 20px",
                    borderRadius: "16px",
                    textAlign: "center",
                    background: "rgba(0,0,0,0.02)",
                    cursor: "pointer"
                  }} className="stack items-center justify-center">
                    <Upload size={32} className="muted" />
                    <div className="b mt8">CSV File Import</div>
                    <div className="muted tiny">
                      {csvImportRole === "ALL" 
                        ? "Headers required: name, email, role" 
                        : `Headers required: name, email (role will be forced to ${csvImportRole})`}
                    </div>
                    <input 
                      type="file" 
                      accept=".csv"
                      onChange={(e) => setCsvFile(e.target.files[0])}
                      style={{ marginTop: "16px", display: "inline-block", maxWidth: "200px" }}
                    />
                    {csvFile && <div className="text-brand tiny b mt8">Selected: {csvFile.name}</div>}
                  </div>

                  <div className="rowEnd" style={{ gap: "12px", marginTop: "16px" }}>
                    <Button type="button" variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={saving || !csvFile}>
                      {saving ? "Importing..." : "Import Batch"}
                    </Button>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}


function AdminPolicy() {
  const [currentUser, setCurrentUser] = useState(null);
  const [maxElectiveCap, setMaxElectiveCap] = useState(2);
  const [domainAllowlist, setDomainAllowlist] = useState(["nu.edu.pk", "fast.edu.pk"]);
  const [newDomainInput, setNewDomainInput] = useState("");
  
  // RBAC Permission Toggles State
  const [rbacRules, setRbacRules] = useState({
    STUDENT: { canEnroll: true, canWithdraw: true, maxElectives: 2 },
    COUNSELOR: { canViewAnalytics: true, canIntervene: true },
    ADMIN: { canManageCourses: true, canExportRoster: true, canOverrideCapacity: false },
    HEAD_ADMIN: { canManageCourses: true, canExportRoster: true, canOverrideCapacity: true, canManageUsers: true }
  });

  const [savingPolicy, setSavingPolicy] = useState(false);
  const isHeadAdmin = currentUser?.isHeadAdmin === true || currentUser?.role === "SUPER_ADMIN";

  useEffect(() => {
    api.auth.getSelf()
      .then(user => setCurrentUser(user))
      .catch(console.error);

    api.admin.policy.get()
      .then(data => {
        if (data.maxElectiveCap) setMaxElectiveCap(data.maxElectiveCap);
        if (data.domainAllowlist) setDomainAllowlist(data.domainAllowlist);
        if (data.rbacRules) setRbacRules(data.rbacRules);
      })
      .catch(console.error);
  }, []);

  const handleSavePolicy = async () => {
    if (!isHeadAdmin) {
      toast.error("Forbidden: Only Head Admin accounts can modify system policy configuration.");
      return;
    }

    setSavingPolicy(true);
    try {
      await api.admin.policy.update({
        maxElectiveCap,
        domainAllowlist,
        rbacRules
      });
      toast.success("Institutional Governance Policy saved successfully to MongoDB!");
    } catch (err) {
      toast.error(err.message || "Failed to save policy.");
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleAddDomainRule = (e) => {
    e.preventDefault();
    if (!newDomainInput.trim()) return;
    const clean = newDomainInput.trim().replace("@", "");
    if (!domainAllowlist.includes(clean)) {
      setDomainAllowlist(prev => [...prev, clean]);
      toast.success(`Allowed email domain extension "@${clean}" registered.`);
    }
    setNewDomainInput("");
  };

  const handleRemoveDomainRule = (dom) => {
    setDomainAllowlist(prev => prev.filter(d => d !== dom));
    toast.success(`Domain extension "@${dom}" removed from allowlist.`);
  };

  const toggleRbacPermission = (role, permKey) => {
    if (!isHeadAdmin) {
      toast.error("Head Admin permission required to modify RBAC policy rules.");
      return;
    }
    setRbacRules(prev => ({
      ...prev,
      [role]: {
        ...prev[role],
        [permKey]: !prev[role][permKey]
      }
    }));
  };

  return (
    <>
      <div className="pageHeader rowBetween">
        <div>
          <h2 className="h2">Institutional Policy & Access Control (RBAC)</h2>
          <p className="muted">Configure role-based permission matrices, university email allowlists, and semester allotment caps.</p>
        </div>
        <Button onClick={handleSavePolicy} style={{ background: "#166534" }} disabled={!isHeadAdmin || savingPolicy}>
          {savingPolicy ? "Saving Policy..." : "💾 Save Policy Configuration"}
        </Button>
      </div>

      <div className="gridMain">
        {/* Left Column: Interactive RBAC Matrix */}
        <Card className="cardPad stack">
          <div className="cardTitle" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>Role-Based Access Control Matrix (RBAC)</span>
            {!isHeadAdmin && <Chip tone="warning">Read-Only View</Chip>}
          </div>
          <div className="muted">Configure functional capabilities and authority tiers per system role.</div>
          <div className="divider mt8" />

          <div className="table mt12">
            <div className="tr th" style={{ gridTemplateColumns: "1.2fr 1fr 1.5fr 1fr" }}>
              <div>Role Tier</div>
              <div>Scope</div>
              <div>Capabilities Matrix</div>
              <div>Head Admin Override</div>
            </div>

            {/* Student Row */}
            <div className="tr row" style={{ gridTemplateColumns: "1.2fr 1fr 1.5fr 1fr" }}>
              <div className="b">STUDENT</div>
              <div><Chip tone="info">Student Portal</Chip></div>
              <div>
                <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", cursor: "pointer" }}>
                  <input type="checkbox" checked={rbacRules.STUDENT.canEnroll} onChange={() => toggleRbacPermission("STUDENT", "canEnroll")} disabled={!isHeadAdmin} />
                  Self-Enrollment Active
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", cursor: "pointer", marginTop: "4px" }}>
                  <input type="checkbox" checked={rbacRules.STUDENT.canWithdraw} onChange={() => toggleRbacPermission("STUDENT", "canWithdraw")} disabled={!isHeadAdmin} />
                  Self-Withdrawal Active
                </label>
              </div>
              <div className="tiny muted">Restricted to 2 Electives</div>
            </div>

            {/* Admin Row */}
            <div className="tr row" style={{ gridTemplateColumns: "1.2fr 1fr 1.5fr 1fr" }}>
              <div className="b">DEPARTMENT ADMIN</div>
              <div><Chip tone="neutral">Admin Console</Chip></div>
              <div>
                <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", cursor: "pointer" }}>
                  <input type="checkbox" checked={rbacRules.ADMIN.canManageCourses} onChange={() => toggleRbacPermission("ADMIN", "canManageCourses")} disabled={!isHeadAdmin} />
                  Manage Courses & Syllabi
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", cursor: "pointer", marginTop: "4px" }}>
                  <input type="checkbox" checked={rbacRules.ADMIN.canExportRoster} onChange={() => toggleRbacPermission("ADMIN", "canExportRoster")} disabled={!isHeadAdmin} />
                  Export Roster CSVs
                </label>
              </div>
              <div className="tiny muted" style={{ color: "#dc2626" }}>No Seat Override Power</div>
            </div>

            {/* Head Admin Row */}
            <div className="tr row" style={{ gridTemplateColumns: "1.2fr 1fr 1.5fr 1fr" }}>
              <div className="b" style={{ color: "#0284c7" }}>HEAD ADMIN</div>
              <div><Chip tone="success">Full Governance</Chip></div>
              <div>
                <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", cursor: "pointer" }}>
                  <input type="checkbox" checked={rbacRules.HEAD_ADMIN.canOverrideCapacity} onChange={() => toggleRbacPermission("HEAD_ADMIN", "canOverrideCapacity")} disabled={!isHeadAdmin} />
                  Emergency Seat Capacity Overrides
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", cursor: "pointer", marginTop: "4px" }}>
                  <input type="checkbox" checked={rbacRules.HEAD_ADMIN.canManageUsers} onChange={() => toggleRbacPermission("HEAD_ADMIN", "canManageUsers")} disabled={!isHeadAdmin} />
                  Approve/Delete User Accounts
                </label>
              </div>
              <div className="tiny b" style={{ color: "#166534" }}>Full System Authority</div>
            </div>
          </div>
        </Card>

        {/* Right Column: Email Domain Allowlist & Semester Allotment Policy */}
        <div className="stack">
          {/* Semester Allotment Cap Policy */}
          <Card className="cardPad stack">
            <div className="cardTitle">Semester Elective Allotment Cap</div>
            <div className="muted tiny">Maximum number of elective courses allowed per student per term.</div>
            <div className="divider mt8" />
            <div style={{ display: "flex", alignItems: "center", gap: "12px", marginTop: "8px" }}>
              <input
                type="number"
                className="input"
                style={{ width: "80px", textAlign: "center", padding: "8px", fontWeight: "bold", fontSize: "16px" }}
                value={maxElectiveCap}
                onChange={(e) => setMaxElectiveCap(Number(e.target.value))}
                min={1}
                max={5}
                disabled={!isHeadAdmin}
              />
              <span className="tiny muted">Electives / Student (Default: 2)</span>
            </div>
          </Card>

          {/* Email Domain Allowlist Policy Manager */}
          <Card className="cardPad stack">
            <div className="cardTitle">University Email Domain Allowlist</div>
            <div className="muted tiny">Approved email domain extensions permitted for self-registration.</div>
            <div className="divider mt8" />

            <form onSubmit={handleAddDomainRule} style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
              <input
                className="input"
                style={{ flex: 1, padding: "8px 12px", fontSize: "13px" }}
                placeholder="e.g. fast.edu.pk"
                value={newDomainInput}
                onChange={(e) => setNewDomainInput(e.target.value)}
                disabled={!isHeadAdmin}
              />
              <Button type="submit" variant="dark" style={{ fontSize: "12px" }} disabled={!isHeadAdmin}>
                Add Domain
              </Button>
            </form>

            <div className="tagRow mt12" style={{ gap: "6px" }}>
              {domainAllowlist.map(dom => (
                <Chip key={dom} tone="info" style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                  @{dom}
                  {isHeadAdmin && (
                    <span onClick={() => handleRemoveDomainRule(dom)} style={{ cursor: "pointer", marginLeft: "4px", color: "#dc2626" }}>
                      ✕
                    </span>
                  )}
                </Chip>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

function AdminCoursesAndDomains() {
  const [courses, setCourses] = useState([]);
  const [domains, setDomains] = useState([]);
  const [tags, setTags] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [domainFilter, setDomainFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState("add"); // "add" | "edit"
  const [editingId, setEditingId] = useState(null);
  
  // Course Form
  const [courseForm, setCourseForm] = useState({
    courseCode: "",
    title: "",
    creditHours: 3,
    description: "",
    domains: [],
    interestTags: [],
    status: "Offered"
  });
  const [syllabusFile, setSyllabusFile] = useState(null);

  // Taxonomy forms
  const [newDomain, setNewDomain] = useState({ name: "", description: "" });
  const [newTag, setNewTag] = useState({ name: "", domain: "", description: "" });

  const [systemPolicy, setSystemPolicy] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const isHeadAdmin = currentUser?.isHeadAdmin === true || currentUser?.role === "SUPER_ADMIN";
  
  // Dynamic RBAC check: if ADMIN has canManageCourses === false, block course management actions
  const canManageCourses = isHeadAdmin || (systemPolicy?.rbacRules?.ADMIN?.canManageCourses !== false);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [coursesData, domainsData, tagsData, policyData, selfUser] = await Promise.all([
        api.admin.courses.list(),
        api.admin.domains.list(),
        api.admin.tags.list(),
        api.admin.policy.get().catch(() => null),
        api.auth.getSelf().catch(() => null)
      ]);
      setCourses(coursesData);
      setDomains(domainsData);
      setTags(tagsData);
      if (policyData) setSystemPolicy(policyData);
      if (selfUser) setCurrentUser(selfUser);
      
      // Auto-set first domain as default in tag creation form if available
      if (domainsData.length > 0 && !newTag.domain) {
        setNewTag(prev => ({ ...prev, domain: domainsData[0]._id }));
      }
    } catch (err) {
      setError(err.message || "Failed to fetch catalog taxonomy.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const clearSuccess = () => {
    setTimeout(() => setSuccess(""), 4000);
  };

  // --- Elective Filter Logic ---
  const filteredCourses = useMemo(() => {
    return courses.filter(course => {
      const matchesSearch = 
        course.courseCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
        course.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (course.description || "").toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesDomain = !domainFilter || course.domains.some(d => d._id === domainFilter);
      const matchesTag = !tagFilter || course.interestTags.some(t => t._id === tagFilter);

      return matchesSearch && matchesDomain && matchesTag;
    });
  }, [courses, searchQuery, domainFilter, tagFilter]);

  // --- Course CRUD Handlers ---
  const handleOpenAddModal = () => {
    setModalMode("add");
    setEditingId(null);
    setCourseForm({
      courseCode: "",
      title: "",
      creditHours: 3,
      description: "",
      domains: [],
      interestTags: [],
      status: "Offered"
    });
    setSyllabusFile(null);
    setModalOpen(true);
  };

  const handleOpenEditModal = (course) => {
    setModalMode("edit");
    setEditingId(course._id);
    setCourseForm({
      courseCode: course.courseCode,
      title: course.title,
      creditHours: course.creditHours || 3,
      description: course.description || "",
      domains: course.domains.map(d => d._id),
      interestTags: course.interestTags.map(t => t._id),
      status: course.status || "Offered"
    });
    setSyllabusFile(null);
    setModalOpen(true);
  };

  const handleCourseSubmit = async (e) => {
    e.preventDefault();
    if (!courseForm.courseCode || !courseForm.title || !courseForm.description) {
      setError("Please fill out all required fields.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const formData = new FormData();
      formData.append("courseCode", courseForm.courseCode.trim());
      formData.append("title", courseForm.title.trim());
      formData.append("creditHours", Number(courseForm.creditHours));
      formData.append("description", courseForm.description.trim());
      formData.append("status", courseForm.status);
      formData.append("domains", JSON.stringify(courseForm.domains));
      formData.append("interestTags", JSON.stringify(courseForm.interestTags));

      if (syllabusFile) {
        formData.append("syllabus", syllabusFile);
      }

      if (modalMode === "add") {
        await api.admin.courses.create(formData);
        setSuccess("Elective course added successfully!");
      } else {
        await api.admin.courses.update(editingId, formData);
        setSuccess("Elective course updated successfully!");
      }

      setModalOpen(false);
      clearSuccess();
      fetchData();
    } catch (err) {
      setError(err.message || "Failed to save elective course.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCourse = async (id) => {
    if (!window.confirm("Are you sure you want to delete this course elective?")) return;
    try {
      setError("");
      await api.admin.courses.delete(id);
      setSuccess("Elective removed from catalog.");
      clearSuccess();
      fetchData();
    } catch (err) {
      setError(err.message || "Failed to delete elective.");
    }
  };

  // --- Domain CRUD Handlers ---
  const handleAddDomain = async (e) => {
    e.preventDefault();
    if (!newDomain.name.trim()) return;

    try {
      setError("");
      await api.admin.domains.create(newDomain);
      setNewDomain({ name: "", description: "" });
      setSuccess("Domain added successfully!");
      clearSuccess();
      fetchData();
    } catch (err) {
      setError(err.message || "Failed to create domain.");
    }
  };

  const handleDeleteDomain = async (id) => {
    if (!window.confirm("Deleting a domain will also delete all child tags mapped to it. Proceed?")) return;
    try {
      setError("");
      await api.admin.domains.delete(id);
      setSuccess("Domain and child tags deleted.");
      clearSuccess();
      fetchData();
    } catch (err) {
      setError(err.message || "Failed to delete domain.");
    }
  };

  // --- Tag CRUD Handlers ---
  const handleAddTag = async (e) => {
    e.preventDefault();
    if (!newTag.name.trim() || !newTag.domain) return;

    try {
      setError("");
      await api.admin.tags.create(newTag);
      setNewTag(prev => ({ ...prev, name: "", description: "" }));
      setSuccess("Interest tag registered!");
      clearSuccess();
      fetchData();
    } catch (err) {
      setError(err.message || "Failed to create interest tag.");
    }
  };

  const handleDeleteTag = async (id) => {
    if (!window.confirm("Are you sure you want to delete this interest tag?")) return;
    try {
      setError("");
      await api.admin.tags.delete(id);
      setSuccess("Interest tag deleted.");
      clearSuccess();
      fetchData();
    } catch (err) {
      setError(err.message || "Failed to delete tag.");
    }
  };

  const toggleDomainSelection = (id) => {
    setCourseForm(prev => {
      const active = prev.domains.includes(id);
      return {
        ...prev,
        domains: active ? prev.domains.filter(x => x !== id) : [...prev.domains, id]
      };
    });
  };

  const toggleTagSelection = (id) => {
    setCourseForm(prev => {
      const active = prev.interestTags.includes(id);
      return {
        ...prev,
        interestTags: active ? prev.interestTags.filter(x => x !== id) : [...prev.interestTags, id]
      };
    });
  };

  return (
    <>
      <div className="pageHeader rowBetween">
        <div>
          <h2 className="h2" style={{ background: "linear-gradient(90deg, var(--slate), var(--blue))", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            Admin Course & Domain Management
          </h2>
          <p className="muted">Configure university academic domains, interest tags, and manage RAG-indexed course syllabi.</p>
        </div>
        {canManageCourses ? (
          <Button onClick={handleOpenAddModal} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <Plus size={18} /> Add Elective Course
          </Button>
        ) : (
          <Chip tone="warning">🔒 Course Management Disabled by Head Admin Policy</Chip>
        )}
      </div>

      {!canManageCourses && (
        <div style={{ padding: "12px 16px", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "12px", color: "#92400e", marginBottom: "16px", fontSize: "13px", fontWeight: "600" }}>
          🔒 Institutional RBAC Policy Enforcement: Standard Admin accounts currently have `canManageCourses: false`. Course additions, updates, and deletions are disabled per Head Admin policy.
        </div>
      )}

      {error && (
        <div style={{ padding: "12px", background: "rgba(239, 68, 68, 0.1)", border: "1px solid rgba(239, 68, 68, 0.2)", borderRadius: "12px", color: "#b91c1c", marginBottom: "16px", fontSize: "14px" }}>
          ⚠ {error}
        </div>
      )}

      {success && (
        <div style={{ padding: "12px", background: "rgba(34, 197, 94, 0.1)", border: "1px solid rgba(34, 197, 94, 0.2)", borderRadius: "12px", color: "#15803d", marginBottom: "16px", fontSize: "14px" }}>
          ✓ {success}
        </div>
      )}

      <div className="gridMain">
        {/* Left Area: Electives Catalog list */}
        <div className="stack">
          <Card className="cardPad">
            <div className="rowBetween" style={{ alignItems: "center", marginBottom: "12px" }}>
              <div className="cardTitle">Electives Catalog</div>
              <div className="tableTools">
                <input
                  className="tableSearch"
                  placeholder="Search code, title, details..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  maxLength={100}
                  style={{ borderRadius: "12px", padding: "8px 12px" }}
                />
                
                <select
                  value={domainFilter}
                  onChange={(e) => setDomainFilter(e.target.value)}
                  style={{ border: "1px solid var(--line)", borderRadius: "12px", padding: "8px 12px", background: "white", outline: "none", fontSize: "13px" }}
                >
                  <option value="">All Domains</option>
                  {domains.map(d => (
                    <option key={d._id} value={d._id}>{d.name}</option>
                  ))}
                </select>

                <select
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value)}
                  style={{ border: "1px solid var(--line)", borderRadius: "12px", padding: "8px 12px", background: "white", outline: "none", fontSize: "13px" }}
                >
                  <option value="">All Tags</option>
                  {tags.map(t => (
                    <option key={t._id} value={t._id}>{t.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="table" style={{ marginTop: "16px" }}>
              <div className="tr th" style={{ gridTemplateColumns: "0.8fr 1.5fr 0.6fr 1.2fr 1.2fr 0.8fr 0.8fr" }}>
                <div>Code</div>
                <div>Title</div>
                <div>Credits</div>
                <div>Domains</div>
                <div>Tags</div>
                <div>Status</div>
                <div>Actions</div>
              </div>

              {loading ? (
                <div style={{ padding: "32px", textAlign: "center", color: "var(--muted)" }}>
                  Loading electives catalog...
                </div>
              ) : filteredCourses.length === 0 ? (
                <div style={{ padding: "32px", textAlign: "center", color: "var(--muted)" }}>
                  No courses found matching filters.
                </div>
              ) : (
                filteredCourses.map(course => (
                  <div key={course._id} className="tr row" style={{ gridTemplateColumns: "0.8fr 1.5fr 0.6fr 1.2fr 1.2fr 0.8fr 0.8fr" }}>
                    <div className="b">{course.courseCode}</div>
                    <div>
                      <div className="b">{course.title}</div>
                      <div className="muted tiny" style={{ display: "flex", alignItems: "center", gap: "4px", marginTop: "2px" }}>
                        <FileText size={12} />
                        {course.syllabusVector && course.syllabusVector.length > 0 ? (
                          <span style={{ color: "#166534", fontWeight: "bold" }}>Indexed (RAG Active)</span>
                        ) : (
                          <span style={{ color: "#991b1b" }}>No Syllabus Vector</span>
                        )}
                      </div>
                    </div>
                    <div>{course.creditHours} hrs</div>
                    <div className="tagRow">
                      {course.domains?.map(d => (
                        <Chip key={d._id} tone="info">{d.name}</Chip>
                      )) || <span className="muted">-</span>}
                    </div>
                    <div className="tagRow">
                      {course.interestTags?.map(t => (
                        <Chip key={t._id} tone="success">{t.name}</Chip>
                      )) || <span className="muted">-</span>}
                    </div>
                    <div>
                      <Chip tone={
                        (course.enrolledCount >= (course.maxCapacity || 50) || course.status === "Seats Full") ? "danger" : 
                        course.status === "Offered" ? "success" : "neutral"
                      }>
                        {(course.enrolledCount >= (course.maxCapacity || 50) || course.status === "Seats Full") ? "Seats Full" : course.status}
                      </Chip>
                      <div className="muted tiny" style={{ marginTop: "2px", fontWeight: "500" }}>
                        {course.enrolledCount || 0}/{course.maxCapacity || 50} Enrolled
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "6px" }}>
                      <IconButton onClick={() => handleOpenEditModal(course)} title="Edit course metadata">
                        <Edit size={14} />
                      </IconButton>
                      <IconButton onClick={() => handleDeleteCourse(course._id)} title="Delete course" style={{ color: "#b91c1c" }}>
                        <Trash2 size={14} />
                      </IconButton>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>

        {/* Right Area: Taxonomy Management (Domains and Tags Card Panels) */}
        <div className="stack">
          {/* Domains Card */}
          <Card className="cardPad">
            <div className="cardTitle" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <BookOpen size={18} /> Domains Taxonomy
            </div>
            <p className="muted tiny mt6">Define primary academic tracks for recommenders.</p>

            <form onSubmit={handleAddDomain} style={{ marginTop: "12px" }}>
              <div className="stack" style={{ gap: "8px" }}>
                <input
                  className="input"
                  style={{ border: "1px solid var(--line)", padding: "8px 12px", borderRadius: "10px", width: "100%", outline: "none", fontSize: "13px" }}
                  placeholder="New Domain (e.g. Artificial Intelligence)"
                  value={newDomain.name}
                  onChange={(e) => setNewDomain(prev => ({ ...prev, name: e.target.value }))}
                  onFocus={(e) => e.target.select()}
                  maxLength={50}
                  required
                />
                <input
                  className="input"
                  style={{ border: "1px solid var(--line)", padding: "8px 12px", borderRadius: "10px", width: "100%", outline: "none", fontSize: "13px" }}
                  placeholder="Short Description"
                  value={newDomain.description}
                  onChange={(e) => setNewDomain(prev => ({ ...prev, description: e.target.value }))}
                  onFocus={(e) => e.target.select()}
                  maxLength={200}
                />
                <Button type="submit" variant="dark" style={{ width: "100%", fontSize: "13px", padding: "8px" }}>
                  Add Domain
                </Button>
              </div>
            </form>

            <div className="tagRow mt12" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {domains.length === 0 ? (
                <div className="muted tiny">No academic domains configured.</div>
              ) : (
                domains.map(d => (
                  <div key={d._id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "rgba(15,23,42,0.03)", padding: "8px 10px", borderRadius: "10px", border: "1px solid var(--line)" }}>
                    <div>
                      <div className="b" style={{ fontSize: "13px" }}>{d.name}</div>
                      {d.description && <div className="muted tiny" style={{ marginTop: "2px" }}>{d.description}</div>}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteDomain(d._id)}
                      style={{ border: "none", background: "transparent", color: "#ef4444", cursor: "pointer", display: "flex", alignItems: "center" }}
                      title="Delete domain"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </Card>

          {/* Tags Card */}
          <Card className="cardPad">
            <div className="cardTitle" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <Tags size={18} /> Interest Tags
            </div>
            <p className="muted tiny mt6">Keywords synchronized dynamically with the NLP engines.</p>

            <form onSubmit={handleAddTag} style={{ marginTop: "12px" }}>
              <div className="stack" style={{ gap: "8px" }}>
                <input
                  className="input"
                  style={{ border: "1px solid var(--line)", padding: "8px 12px", borderRadius: "10px", width: "100%", outline: "none", fontSize: "13px" }}
                  placeholder="New Tag (e.g. RAG, Web-Dev)"
                  value={newTag.name}
                  onChange={(e) => setNewTag(prev => ({ ...prev, name: e.target.value }))}
                  onFocus={(e) => e.target.select()}
                  maxLength={50}
                  required
                />
                
                <select
                  value={newTag.domain}
                  onChange={(e) => setNewTag(prev => ({ ...prev, domain: e.target.value }))}
                  style={{ border: "1px solid var(--line)", padding: "8px 12px", borderRadius: "10px", background: "white", outline: "none", fontSize: "13px" }}
                  required
                >
                  <option value="" disabled>Select Domain Map</option>
                  {domains.map(d => (
                    <option key={d._id} value={d._id}>{d.name}</option>
                  ))}
                </select>

                <input
                  className="input"
                  style={{ border: "1px solid var(--line)", padding: "8px 12px", borderRadius: "10px", width: "100%", outline: "none", fontSize: "13px" }}
                  placeholder="Description"
                  value={newTag.description}
                  onChange={(e) => setNewTag(prev => ({ ...prev, description: e.target.value }))}
                  onFocus={(e) => e.target.select()}
                  maxLength={200}
                />
                <Button type="submit" variant="dark" style={{ width: "100%", fontSize: "13px", padding: "8px" }}>
                  Add Interest Tag
                </Button>
              </div>
            </form>

            <div className="tagRow mt12" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {tags.length === 0 ? (
                <div className="muted tiny">No NLP tags registered.</div>
              ) : (
                tags.map(t => (
                  <div key={t._id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "rgba(34,197,94,0.03)", padding: "8px 10px", borderRadius: "10px", border: "1px solid rgba(34,197,94,0.12)" }}>
                    <div>
                      <div className="b" style={{ fontSize: "13px", display: "flex", alignItems: "center", gap: "4px" }}>
                        {t.name}
                        <Chip tone="info" className="tiny" style={{ fontSize: "10px", padding: "1px 6px" }}>
                          {t.domain?.name || "No Domain"}
                        </Chip>
                      </div>
                      {t.description && <div className="muted tiny" style={{ marginTop: "2px" }}>{t.description}</div>}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteTag(t._id)}
                      style={{ border: "none", background: "transparent", color: "#ef4444", cursor: "pointer", display: "flex", alignItems: "center" }}
                      title="Delete interest tag"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* --- ADD/EDIT COURSE MODAL (TAILWIND V4 BLENDED GLASSMORPHIC LAYOUT) --- */}
      <AnimatePresence>
        {modalOpen && (
          <div style={{ position: "fixed", inset: 0, zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: "20px" }}>
            {/* Overlay */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setModalOpen(false)}
              style={{ position: "absolute", inset: 0, background: "rgba(15,23,42,0.4)", backdropFilter: "blur(4px)" }}
            />

            {/* Modal Card content */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="card"
              style={{ position: "relative", zIndex: 10, width: "100%", maxWidth: "680px", maxHeight: "90vh", overflow: "auto", background: "rgba(255, 255, 255, 0.96)", boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)" }}
            >
              <div className="rowBetween" style={{ padding: "16px 20px", borderBottom: "1px solid var(--line)", alignItems: "center" }}>
                <div style={{ fontWeight: "bold", fontSize: "18px" }}>
                  {modalMode === "add" ? "Create Master Catalog Course" : "Edit Elective Metadata"}
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  style={{ border: "none", background: "transparent", cursor: "pointer", padding: "4px" }}
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleCourseSubmit} style={{ padding: "20px" }} className="stack">
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1.5fr", gap: "16px" }}>
                  <div>
                    <label className="label">Course Code *</label>
                    <input
                      className="input"
                      style={{ border: "1px solid var(--line)", padding: "10px 12px", borderRadius: "12px", width: "100%", background: "white", outline: "none", marginTop: "4px" }}
                      placeholder="e.g. CS-412"
                      value={courseForm.courseCode}
                      onChange={(e) => setCourseForm(prev => ({ ...prev, courseCode: e.target.value }))}
                      onFocus={(e) => e.target.select()}
                      maxLength={20}
                      required
                      disabled={modalMode === "edit"}
                    />
                  </div>
                  <div>
                    <label className="label">Course Title *</label>
                    <input
                      className="input"
                      style={{ border: "1px solid var(--line)", padding: "10px 12px", borderRadius: "12px", width: "100%", background: "white", outline: "none", marginTop: "4px" }}
                      placeholder="e.g. Deep Learning"
                      value={courseForm.title}
                      onChange={(e) => setCourseForm(prev => ({ ...prev, title: e.target.value }))}
                      onFocus={(e) => e.target.select()}
                      maxLength={100}
                      required
                    />
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginTop: "12px" }}>
                  <div>
                    <label className="label">Credit Hours *</label>
                    <select
                      value={courseForm.creditHours}
                      onChange={(e) => setCourseForm(prev => ({ ...prev, creditHours: Number(e.target.value) }))}
                      style={{ border: "1px solid var(--line)", padding: "10px 12px", borderRadius: "12px", width: "100%", background: "white", outline: "none", marginTop: "4px" }}
                      required
                    >
                      <option value={1}>1 Credit Hour</option>
                      <option value={2}>2 Credit Hours</option>
                      <option value={3}>3 Credit Hours</option>
                      <option value={4}>4 Credit Hours</option>
                    </select>
                  </div>

                  <div>
                    <label className="label">Offering Status</label>
                    <select
                      value={courseForm.status}
                      onChange={(e) => setCourseForm(prev => ({ ...prev, status: e.target.value }))}
                      style={{ border: "1px solid var(--line)", padding: "10px 12px", borderRadius: "12px", width: "100%", background: "white", outline: "none", marginTop: "4px" }}
                    >
                      <option value="Offered">Offered</option>
                      <option value="Seats Full">Seats Full</option>
                      <option value="Not Offered">Not Offered</option>
                    </select>
                  </div>
                </div>

                <div style={{ marginTop: "12px" }}>
                  <label className="label">Course Description (Extractable content for AI matching) *</label>
                  <textarea
                    className="input"
                    rows={4}
                    style={{ border: "1px solid var(--line)", padding: "10px 12px", borderRadius: "12px", width: "100%", background: "white", outline: "none", marginTop: "4px", resize: "vertical", fontFamily: "inherit" }}
                    placeholder="Enter detailed topics, goals, and learning competencies..."
                    value={courseForm.description}
                    onChange={(e) => setCourseForm(prev => ({ ...prev, description: e.target.value }))}
                    onFocus={(e) => e.target.select()}
                    maxLength={2000}
                    required
                  />
                </div>

                {/* PDF Syllabus File upload (UC-11) */}
                <div style={{ marginTop: "12px" }}>
                  <label className="label">Upload Course Syllabus PDF (Generates vector embeddings for RAG)</label>
                  <div style={{ display: "flex", alignItems: "center", gap: "12px", marginTop: "6px" }}>
                    <div style={{ position: "relative", overflow: "hidden", display: "inline-block" }}>
                      <Button type="button" variant="outline" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <Upload size={16} /> Choose PDF File
                      </Button>
                      <input
                        type="file"
                        accept=".pdf"
                        onChange={(e) => setSyllabusFile(e.target.files[0])}
                        style={{ position: "absolute", left: 0, top: 0, opacity: 0, cursor: "pointer", width: "100%", height: "100%" }}
                      />
                    </div>
                    <span className="muted tiny">
                      {syllabusFile ? syllabusFile.name : "No syllabus PDF chosen."}
                    </span>
                  </div>
                </div>

                {/* Interactive Multi-Select Badge Checklists */}
                <div style={{ marginTop: "16px" }}>
                  <label className="label">Map Academic Domains</label>
                  <p className="muted tiny" style={{ marginBottom: "6px" }}>Select primary tracks for catalog organization:</p>
                  <div className="tagRow" style={{ gap: "6px" }}>
                    {domains.length === 0 ? (
                      <span className="muted tiny">Configure domains first in the panel.</span>
                    ) : (
                      domains.map(d => {
                        const isSelected = courseForm.domains.includes(d._id);
                        return (
                          <button
                            key={d._id}
                            type="button"
                            onClick={() => toggleDomainSelection(d._id)}
                            style={{
                              border: isSelected ? "1px solid var(--blue)" : "1px solid var(--line)",
                              background: isSelected ? "rgba(37,99,235,0.1)" : "white",
                              color: isSelected ? "var(--blue)" : "inherit",
                              borderRadius: "999px",
                              padding: "4px 12px",
                              fontSize: "12px",
                              fontWeight: "bold",
                              cursor: "pointer",
                              transition: "all .15s ease"
                            }}
                          >
                            {isSelected ? "✓ " : "+ "} {d.name}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                <div style={{ marginTop: "16px" }}>
                  <label className="label">Map AI/NLP Interest Tags</label>
                  <p className="muted tiny" style={{ marginBottom: "6px" }}>Link missing skill gaps tested in assessments:</p>
                  <div className="tagRow" style={{ gap: "6px" }}>
                    {tags.length === 0 ? (
                      <span className="muted tiny">Configure interest tags first in the panel.</span>
                    ) : (
                      tags.map(t => {
                        const isSelected = courseForm.interestTags.includes(t._id);
                        return (
                          <button
                            key={t._id}
                            type="button"
                            onClick={() => toggleTagSelection(t._id)}
                            style={{
                              border: isSelected ? "1px solid var(--green)" : "1px solid var(--line)",
                              background: isSelected ? "rgba(34,197,94,0.1)" : "white",
                              color: isSelected ? "#15803d" : "inherit",
                              borderRadius: "999px",
                              padding: "4px 12px",
                              fontSize: "12px",
                              fontWeight: "bold",
                              cursor: "pointer",
                              transition: "all .15s ease"
                            }}
                          >
                            {isSelected ? "✓ " : "+ "} {t.name}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                <div style={{ padding: "16px 0 0", display: "flex", justifyContent: "flex-end", gap: "10px", borderTop: "1px solid var(--line)", marginTop: "20px" }}>
                  <Button type="button" variant="ghost" onClick={() => setModalOpen(false)} disabled={saving}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    {saving ? "Indexing/Saving..." : "Save Elective"}
                  </Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}