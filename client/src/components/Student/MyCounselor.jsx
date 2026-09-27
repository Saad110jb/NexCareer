import React, { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import {
  MessageCircle,
  BookOpen,
  StickyNote,
  AlertTriangle,
  Info,
  Send,
  User,
  MapPin,
} from "lucide-react";
import { Card, Chip, Button, Spinner } from "../../ui";
import { api } from "../../services/api";
import toast from "react-hot-toast";

/**
 * Feature #8: Student-side read-only view
 * Students can view their counselor notes, messages, and roadmap (read-only).
 * Students can also send messages to their assigned counselor.
 */
export default function MyCounselor() {
  const [activeTab, setActiveTab] = useState("roadmap");

  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">My Counselor</h2>
        <p className="muted">View your counselor's feedback, roadmap, and messages.</p>
      </div>

      {/* Tab Navigation */}
      <div style={{ display: "flex", gap: 6, marginBottom: 16 }}>
        {[
          { key: "roadmap", label: "Roadmap", icon: <MapPin size={14} /> },
          { key: "notes", label: "Notes", icon: <StickyNote size={14} /> },
          { key: "messages", label: "Messages", icon: <MessageCircle size={14} /> },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "10px 16px",
              borderRadius: 14,
              border: `1px solid ${activeTab === tab.key ? "rgba(37,99,235,0.35)" : "rgba(11,18,32,0.10)"}`,
              background: activeTab === tab.key ? "rgba(37,99,235,0.08)" : "rgba(255,255,255,0.9)",
              fontWeight: 800,
              fontSize: 13,
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "roadmap" && <MyRoadmap />}
      {activeTab === "notes" && <MyNotes />}
      {activeTab === "messages" && <MyMessages />}
    </>
  );
}

// ─── My Roadmap (read-only) ───────────────────────────────────────────────
function MyRoadmap() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadRoadmap();
  }, []);

  const loadRoadmap = async () => {
    try {
      setLoading(true);
      const result = await api.counselor.student.getMyRoadmap();
      setData(result);
    } catch {
      toast.error("Failed to load roadmap");
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="center mt16"><Spinner size={24} /></div>;

  const systemRecs = data?.systemRecommendations || [];
  const counselorRecs = data?.counselorRecommendations || [];

  return (
    <>
      {/* Counselor Modifications */}
      {counselorRecs.length > 0 && (
        <Card className="cardPad">
          <div className="rowBetween">
            <div className="cardTitle">
              <User size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
              Counselor Roadmap
            </div>
            <Chip tone="success">{counselorRecs.length} items</Chip>
          </div>
          <div className="muted mt6" style={{ fontSize: 13 }}>
            Your counselor has customized these recommendations for you.
          </div>
          <div className="mt12">
            {counselorRecs.map((rec, i) => (
              <div
                key={rec._id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "12px 0",
                  borderBottom: i < counselorRecs.length - 1 ? "1px solid rgba(11,18,32,0.06)" : "none",
                }}
              >
                <div>
                  <div className="b" style={{ fontSize: 14 }}>
                    {rec.courseId?.title || rec.externalCourse?.title || "Custom Recommendation"}
                    {rec.courseId?.courseCode && <span className="muted" style={{ fontWeight: 500 }}> ({rec.courseId.courseCode})</span>}
                  </div>
                  {rec.reason && <div className="muted tiny mt6">{rec.reason}</div>}
                </div>
                <Chip tone={rec.action === "REMOVED" ? "danger" : "success"}>
                  {rec.status?.replace("COUNSELOR_", "")}
                </Chip>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* System Recommendations */}
      <Card className={`cardPad ${counselorRecs.length > 0 ? "mt16" : ""}`}>
        <div className="rowBetween">
          <div className="cardTitle">
            <BookOpen size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
            System Recommendations
          </div>
          <Chip tone="info">{systemRecs.length} courses</Chip>
        </div>
        {systemRecs.length === 0 ? (
          <div className="muted mt12">No system recommendations available yet. Complete your profile and assessments to receive personalized suggestions.</div>
        ) : (
          <div className="mt12">
            {systemRecs.map((rec, i) => (
              <div
                key={rec._id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "10px 0",
                  borderBottom: i < systemRecs.length - 1 ? "1px solid rgba(11,18,32,0.06)" : "none",
                }}
              >
                <div>
                  <div className="b" style={{ fontSize: 13 }}>
                    {rec.courseId?.title || "External"} {rec.courseId?.courseCode ? `(${rec.courseId.courseCode})` : ""}
                  </div>
                  {rec.reason && <div className="muted tiny mt6">{rec.reason}</div>}
                </div>
                {rec.relevanceScore && <Chip tone="info">{rec.relevanceScore}%</Chip>}
              </div>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}

// ─── My Notes (read-only) ─────────────────────────────────────────────────
function MyNotes() {
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadNotes();
  }, []);

  const loadNotes = async () => {
    try {
      setLoading(true);
      const data = await api.counselor.student.getMyNotes();
      setNotes(data.notes || []);
    } catch {
      toast.error("Failed to load notes");
    } finally {
      setLoading(false);
    }
  };

  const typeConfig = {
    GENERAL: { icon: <Info size={14} />, color: "neutral", label: "General" },
    ADVICE: { icon: <MessageCircle size={14} />, color: "info", label: "Advice" },
    WARNING: { icon: <AlertTriangle size={14} />, color: "danger", label: "Warning" },
  };

  if (loading) return <div className="center mt16"><Spinner size={24} /></div>;

  return (
    <Card className="cardPad">
      <div className="rowBetween">
        <div className="cardTitle">Counselor Notes</div>
        <Chip tone="neutral">{notes.length} note{notes.length !== 1 ? "s" : ""}</Chip>
      </div>
      {notes.length === 0 ? (
        <div className="muted mt12">Your counselor hasn't left any notes yet.</div>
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
                  borderBottom: i < notes.length - 1 ? "1px solid rgba(11,18,32,0.06)" : "none",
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
  );
}

// ─── My Messages (read + send) ───────────────────────────────────────────
function MyMessages() {
  const [messages, setMessages] = useState([]);
  const [counselor, setCounselor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    loadMessages();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const loadMessages = async () => {
    try {
      setLoading(true);
      const data = await api.counselor.student.getMyMessages();
      setMessages(data.messages || []);
      setCounselor(data.counselor || null);
    } catch {
      toast.error("Failed to load messages");
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async () => {
    if (!text.trim()) return;
    try {
      setSending(true);
      await api.counselor.student.sendMessage(text.trim());
      setText("");
      loadMessages();
    } catch {
      toast.error("Failed to send message");
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  if (loading) return <div className="center mt16"><Spinner size={24} /></div>;

  if (!counselor) {
    return (
      <Card className="cardPad center">
        <div className="muted" style={{ padding: 40 }}>No counselor assigned to you yet. Contact your department for assignment.</div>
      </Card>
    );
  }

  return (
    <Card style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
      {/* Chat Header */}
      <div style={{
        padding: "14px 16px",
        borderBottom: "1px solid rgba(11,18,32,0.08)",
        display: "flex",
        alignItems: "center",
        gap: 10,
      }}>
        <div style={{
          width: 36,
          height: 36,
          borderRadius: 999,
          background: "linear-gradient(180deg, #16a34a, #0f7a3a)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "white",
          fontWeight: 900,
          fontSize: 13,
        }}>
          {counselor.fullName?.[0] || "C"}
        </div>
        <div>
          <div className="b" style={{ fontSize: 14 }}>{counselor.fullName}</div>
          <div className="muted tiny">{counselor.specialization || "Counselor"}</div>
        </div>
      </div>

      {/* Messages */}
      <div style={{
        flex: 1,
        overflowY: "auto",
        padding: 16,
        display: "flex",
        flexDirection: "column",
        gap: 10,
        minHeight: 300,
        maxHeight: 400,
      }}>
        {messages.length === 0 ? (
          <div className="center muted" style={{ padding: 40 }}>No messages yet. Start a conversation with your counselor!</div>
        ) : (
          messages.map((msg, i) => {
            const isMine = msg.senderRole === "STUDENT";
            const time = new Date(msg.createdAt).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
            return (
              <motion.div
                key={msg._id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.02 }}
                style={{ alignSelf: isMine ? "flex-end" : "flex-start", maxWidth: "75%" }}
              >
                <div style={{
                  padding: "10px 14px",
                  borderRadius: isMine ? "16px 16px 4px 16px" : "16px 16px 16px 4px",
                  background: isMine
                    ? "linear-gradient(180deg, rgba(37,99,235,0.9), rgba(29,78,216,0.9))"
                    : "rgba(11,18,32,0.05)",
                  color: isMine ? "white" : "inherit",
                  fontSize: 14,
                  lineHeight: 1.5,
                }}>
                  {msg.text}
                </div>
                <div className="muted tiny" style={{ marginTop: 4, textAlign: isMine ? "right" : "left" }}>{time}</div>
              </motion.div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div style={{
        padding: "12px 16px",
        borderTop: "1px solid rgba(11,18,32,0.08)",
        display: "flex",
        gap: 10,
        alignItems: "flex-end",
      }}>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Type a message to your counselor..."
          maxLength={1000}
          rows={1}
          style={{
            flex: 1,
            padding: "10px 14px",
            borderRadius: 14,
            border: "1px solid rgba(11,18,32,0.12)",
            background: "rgba(255,255,255,0.92)",
            outline: "none",
            resize: "none",
            fontFamily: "inherit",
            fontSize: 14,
          }}
        />
        <Button onClick={handleSend} disabled={sending || !text.trim()} style={{ padding: "10px 16px", flexShrink: 0 }}>
          {sending ? <Spinner size={16} /> : <Send size={16} />}
        </Button>
      </div>
    </Card>
  );
}
