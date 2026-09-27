import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Check, Plus, Trash2, ArrowUpDown, Edit3 } from "lucide-react";
import { Card, Chip, Button, Spinner } from "../../ui";
import { api } from "../../services/api";
import toast from "react-hot-toast";

/**
 * Feature #2: Recommendation Control
 * Counselors can approve, modify, add, or remove individual course recommendations
 * and directly adjust/reorder the student's learning roadmap.
 */
export default function RecommendationControl({ studentId, students }) {
  const [selectedStudentId, setSelectedStudentId] = useState(studentId || "");
  const [systemRecs, setSystemRecs] = useState([]);
  const [counselorRecs, setCounselorRecs] = useState([]);
  const [loading, setLoading] = useState(false);

  // Add new recommendation form
  const [showAddForm, setShowAddForm] = useState(false);
  const [addTitle, setAddTitle] = useState("");
  const [addPlatform, setAddPlatform] = useState("");
  const [addUrl, setAddUrl] = useState("");
  const [addReason, setAddReason] = useState("");

  useEffect(() => {
    if (selectedStudentId) loadRoadmap();
  }, [selectedStudentId]);

  const loadRoadmap = async () => {
    try {
      setLoading(true);
      const data = await api.counselor.getStudentRoadmap(selectedStudentId);
      setSystemRecs(data.systemRecommendations || []);
      setCounselorRecs(data.counselorRecommendations || []);
    } catch (err) {
      toast.error("Failed to load roadmap");
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (action, rec) => {
    try {
      const data = {
        studentId: selectedStudentId,
        action,
        courseId: rec.courseId?._id || null,
        originalRecommendationId: rec._id || null,
        reason: "",
      };

      // Prompt for reason on modify/remove
      if (action === "MODIFIED" || action === "REMOVED") {
        const reason = prompt(`Enter reason for ${action.toLowerCase()} this recommendation:`);
        if (!reason) return;
        data.reason = reason;
      }

      await api.counselor.updateRecommendation(data);
      toast.success(`Recommendation ${action.toLowerCase()} successfully`);
      loadRoadmap();
    } catch (err) {
      toast.error("Failed to update recommendation");
    }
  };

  const handleAddNew = async () => {
    if (!addTitle.trim()) {
      toast.error("Please enter a course title");
      return;
    }
    try {
      await api.counselor.updateRecommendation({
        studentId: selectedStudentId,
        action: "ADDED",
        reason: addReason,
        externalCourse: {
          title: addTitle,
          platform: addPlatform || "Custom",
          url: addUrl,
        },
      });
      toast.success("Recommendation added");
      setShowAddForm(false);
      setAddTitle("");
      setAddPlatform("");
      setAddUrl("");
      setAddReason("");
      loadRoadmap();
    } catch (err) {
      toast.error("Failed to add recommendation");
    }
  };

  // Build existing actions map for quick lookup
  const actionMap = {};
  counselorRecs.forEach((cr) => {
    if (cr.originalRecommendationId) {
      actionMap[cr.originalRecommendationId] = cr;
    }
  });

  const studentName = students?.find((s) => s._id === selectedStudentId)?.fullName || "Select Student";

  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Recommendation Control</h2>
        <p className="muted">Approve, modify, or add course recommendations for a student.</p>
      </div>

      {/* Student Selector */}
      <Card className="cardPad">
        <div className="rowBetween" style={{ alignItems: "center" }}>
          <div className="cardTitle">Select Student</div>
          <select
            value={selectedStudentId}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            style={{
              padding: "8px 12px",
              borderRadius: 12,
              border: "1px solid rgba(11,18,32,0.12)",
              background: "rgba(255,255,255,0.92)",
              fontWeight: 700,
              minWidth: 260,
            }}
          >
            <option value="">-- Select a student --</option>
            {(students || []).map((s) => (
              <option key={s._id} value={s._id}>{s.fullName} ({s.email})</option>
            ))}
          </select>
        </div>
      </Card>

      {!selectedStudentId ? (
        <Card className="cardPad mt16 center">
          <div className="muted" style={{ padding: 40 }}>Select a student to manage their recommendations.</div>
        </Card>
      ) : loading ? (
        <div className="center mt16"><Spinner size={28} /></div>
      ) : (
        <>
          {/* System Recommendations */}
          <Card className="cardPad mt16">
            <div className="rowBetween">
              <div>
                <div className="cardTitle">System Recommendations</div>
                <div className="muted">AI-generated course suggestions. Approve, modify, or remove them.</div>
              </div>
              <Chip tone="info">{systemRecs.length} recommendations</Chip>
            </div>

            {systemRecs.length === 0 ? (
              <div className="muted mt12">No system recommendations available for this student.</div>
            ) : (
              <div className="mt12">
                {systemRecs.map((rec, i) => {
                  const existingAction = actionMap[rec._id];
                  return (
                    <motion.div
                      key={rec._id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.04 }}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "12px 0",
                        borderBottom: "1px solid rgba(11,18,32,0.06)",
                      }}
                    >
                      <div style={{ flex: 1 }}>
                        <div className="b" style={{ fontSize: 14 }}>
                          {rec.courseId?.title || "Unknown Course"}
                          {rec.courseId?.courseCode && <span className="muted" style={{ fontWeight: 500 }}> ({rec.courseId.courseCode})</span>}
                        </div>
                        {rec.reason && <div className="muted tiny mt6">{rec.reason}</div>}
                        {existingAction && (
                          <Chip tone={existingAction.action === "REMOVED" ? "danger" : "success"} className="mt6">
                            {existingAction.status.replace("COUNSELOR_", "")}
                          </Chip>
                        )}
                      </div>
                      <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                        {rec.relevanceScore && <Chip tone="info">{rec.relevanceScore}%</Chip>}
                        {!existingAction && (
                          <>
                            <Button variant="outline" style={{ padding: "6px 10px", fontSize: 12 }} onClick={() => handleAction("APPROVED", rec)}>
                              <Check size={14} /> Approve
                            </Button>
                            <Button variant="ghost" style={{ padding: "6px 10px", fontSize: 12 }} onClick={() => handleAction("MODIFIED", rec)}>
                              <Edit3 size={14} />
                            </Button>
                            <Button variant="ghost" style={{ padding: "6px 10px", fontSize: 12 }} onClick={() => handleAction("REMOVED", rec)}>
                              <Trash2 size={14} />
                            </Button>
                          </>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Counselor-Added Recommendations (Roadmap) */}
          <Card className="cardPad mt16">
            <div className="rowBetween">
              <div>
                <div className="cardTitle">Counselor Roadmap</div>
                <div className="muted">Counselor-added or modified recommendations.</div>
              </div>
              <Button variant="outline" style={{ fontSize: 13 }} onClick={() => setShowAddForm(!showAddForm)}>
                <Plus size={14} style={{ marginRight: 4 }} /> Add Course
              </Button>
            </div>

            {showAddForm && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                className="mt12"
                style={{ padding: 16, background: "rgba(37,99,235,0.04)", borderRadius: 14, border: "1px solid rgba(37,99,235,0.12)" }}
              >
                <div className="cardTitle" style={{ fontSize: 14 }}>Add Custom Recommendation</div>
                <div className="mt8">
                  <label className="label">Course Title *</label>
                  <input className="input mt6" value={addTitle} onChange={(e) => setAddTitle(e.target.value)} placeholder="e.g. Docker & Kubernetes Fundamentals" style={inputStyle} />
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }} className="mt8">
                  <div>
                    <label className="label">Platform</label>
                    <input className="input mt6" value={addPlatform} onChange={(e) => setAddPlatform(e.target.value)} placeholder="e.g. Coursera" style={inputStyle} />
                  </div>
                  <div>
                    <label className="label">URL</label>
                    <input className="input mt6" value={addUrl} onChange={(e) => setAddUrl(e.target.value)} placeholder="https://..." style={inputStyle} />
                  </div>
                </div>
                <div className="mt8">
                  <label className="label">Reason</label>
                  <textarea className="input mt6" value={addReason} onChange={(e) => setAddReason(e.target.value)} placeholder="Why are you recommending this?" style={{ ...inputStyle, minHeight: 60, resize: "vertical" }} />
                </div>
                <div className="rowBetween mt12">
                  <Button variant="ghost" onClick={() => setShowAddForm(false)}>Cancel</Button>
                  <Button onClick={handleAddNew}>Add Recommendation</Button>
                </div>
              </motion.div>
            )}

            {counselorRecs.filter((r) => !r.originalRecommendationId).length === 0 && !showAddForm && (
              <div className="muted mt12">No custom recommendations added yet.</div>
            )}

            {counselorRecs.filter((r) => !r.originalRecommendationId || r.action === "ADDED").map((rec, i) => (
              <div
                key={rec._id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "12px 0",
                  borderBottom: "1px solid rgba(11,18,32,0.06)",
                }}
              >
                <div>
                  <div className="b" style={{ fontSize: 14 }}>
                    {rec.courseId?.title || rec.externalCourse?.title || "Custom"}
                  </div>
                  {rec.reason && <div className="muted tiny mt6">{rec.reason}</div>}
                  <Chip tone="success" className="mt6">{rec.status.replace("COUNSELOR_", "")}</Chip>
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  {rec.externalCourse?.url && (
                    <a href={rec.externalCourse.url} target="_blank" rel="noopener noreferrer" className="linkBtn" style={{ fontSize: 12 }}>
                      Open ↗
                    </a>
                  )}
                  <Chip tone="neutral">#{rec.orderIndex + 1}</Chip>
                </div>
              </div>
            ))}
          </Card>
        </>
      )}
    </>
  );
}

const inputStyle = {
  width: "100%",
  padding: "10px 12px",
  borderRadius: 12,
  border: "1px solid rgba(11,18,32,0.12)",
  background: "rgba(255,255,255,0.92)",
  outline: "none",
};
