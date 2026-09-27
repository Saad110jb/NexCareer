import React, { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { MessageCircle, AlertTriangle, Info, Send } from "lucide-react";
import { Card, Chip, Button, Spinner } from "../../ui";
import { api } from "../../services/api";
import toast from "react-hot-toast";

/**
 * Feature #3: Feedback / Notes System
 * Counselors can attach timestamped notes/advice/warnings to a student.
 * Notes are append-only and attributed to the counselor who wrote them.
 */
export default function FeedbackNotes({ studentId, students }) {
  const [selectedStudentId, setSelectedStudentId] = useState(studentId || "");
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [noteType, setNoteType] = useState("GENERAL");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (selectedStudentId) loadNotes();
  }, [selectedStudentId]);

  const loadNotes = async () => {
    try {
      setLoading(true);
      const data = await api.counselor.getStudentNotes(selectedStudentId);
      setNotes(data.notes || []);
    } catch (err) {
      toast.error("Failed to load notes");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!noteText.trim()) {
      toast.error("Please enter a note");
      return;
    }
    try {
      setSubmitting(true);
      await api.counselor.addNote({
        studentId: selectedStudentId,
        text: noteText.trim(),
        type: noteType,
      });
      toast.success("Note added successfully");
      setNoteText("");
      setNoteType("GENERAL");
      loadNotes();
    } catch (err) {
      toast.error("Failed to add note");
    } finally {
      setSubmitting(false);
    }
  };

  const typeConfig = {
    GENERAL: { icon: <Info size={14} />, color: "neutral", label: "General" },
    ADVICE: { icon: <MessageCircle size={14} />, color: "info", label: "Advice" },
    WARNING: { icon: <AlertTriangle size={14} />, color: "danger", label: "Warning" },
  };

  const studentName = students?.find((s) => s._id === selectedStudentId)?.fullName || "";

  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Counselor Notes</h2>
        <p className="muted">Attach advice, suggestions, or warnings to your students.</p>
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
          <div className="muted" style={{ padding: 40 }}>Select a student to view and add notes.</div>
        </Card>
      ) : (
        <>
          {/* Add Note Form */}
          <Card className="cardPad mt16">
            <div className="cardTitle">Add New Note {studentName && `for ${studentName}`}</div>
            <div className="mt12">
              <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
                {Object.entries(typeConfig).map(([key, cfg]) => (
                  <button
                    key={key}
                    onClick={() => setNoteType(key)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "8px 14px",
                      borderRadius: 12,
                      border: `1px solid ${noteType === key ? "rgba(37,99,235,0.4)" : "rgba(11,18,32,0.10)"}`,
                      background: noteType === key ? "rgba(37,99,235,0.08)" : "rgba(255,255,255,0.9)",
                      fontWeight: 700,
                      fontSize: 13,
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                  >
                    {cfg.icon} {cfg.label}
                  </button>
                ))}
              </div>
              <textarea
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Write your feedback, advice, or warning here..."
                maxLength={2000}
                style={{
                  width: "100%",
                  minHeight: 100,
                  padding: "12px 14px",
                  borderRadius: 14,
                  border: "1px solid rgba(11,18,32,0.12)",
                  background: "rgba(255,255,255,0.92)",
                  outline: "none",
                  resize: "vertical",
                  fontFamily: "inherit",
                  fontSize: 14,
                }}
              />
              <div className="rowBetween mt12">
                <div className="muted tiny">{noteText.length}/2000</div>
                <Button onClick={handleSubmit} disabled={submitting || !noteText.trim()}>
                  {submitting ? <Spinner size={16} /> : <><Send size={14} style={{ marginRight: 4 }} /> Save Note</>}
                </Button>
              </div>
            </div>
          </Card>

          {/* Notes Log */}
          <Card className="cardPad mt16">
            <div className="rowBetween">
              <div className="cardTitle">Note History</div>
              <Chip tone="neutral">{notes.length} note{notes.length !== 1 ? "s" : ""}</Chip>
            </div>

            {loading ? (
              <div className="center mt16"><Spinner size={24} /></div>
            ) : notes.length === 0 ? (
              <div className="muted mt12">No notes recorded for this student yet.</div>
            ) : (
              <div className="mt12">
                {notes.map((note, i) => {
                  const cfg = typeConfig[note.type] || typeConfig.GENERAL;
                  const dateStr = new Date(note.createdAt).toLocaleDateString("en-US", {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  });
                  return (
                    <motion.div
                      key={note._id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.04 }}
                      style={{
                        padding: "14px 0",
                        borderBottom: "1px solid rgba(11,18,32,0.06)",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                          <Chip tone={cfg.color}>{cfg.icon} {cfg.label}</Chip>
                          <span className="muted tiny">{note.counselorName}</span>
                        </div>
                        <span className="muted tiny">{dateStr}</span>
                      </div>
                      <div className="mt8" style={{ fontSize: 14, lineHeight: 1.6 }}>{note.text}</div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </Card>
        </>
      )}
    </>
  );
}
