import React, { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { Send, User, ChevronRight } from "lucide-react";
import { Card, Chip, Button, Spinner } from "../../ui";
import { api } from "../../services/api";
import toast from "react-hot-toast";

/**
 * Feature #4: Communication Module (Messaging)
 * Basic messaging between a counselor and a student, scoped per pair.
 */
export default function Messaging({ studentId }) {
  const [conversations, setConversations] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState(studentId || "");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [msgsLoading, setMsgsLoading] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    if (selectedStudentId) loadMessages();
  }, [selectedStudentId]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const loadConversations = async () => {
    try {
      setLoading(true);
      const data = await api.counselor.getConversations();
      setConversations(data.conversations || []);
    } catch (err) {
      toast.error("Failed to load conversations");
    } finally {
      setLoading(false);
    }
  };

  const loadMessages = async () => {
    try {
      setMsgsLoading(true);
      const data = await api.counselor.getConversation(selectedStudentId);
      setMessages(data.messages || []);
      // Update unread count in conversations list
      setConversations((prev) =>
        prev.map((c) =>
          c.student._id === selectedStudentId ? { ...c, unreadCount: 0 } : c
        )
      );
    } catch (err) {
      toast.error("Failed to load messages");
    } finally {
      setMsgsLoading(false);
    }
  };

  const handleSend = async () => {
    if (!text.trim() || !selectedStudentId) return;
    try {
      setSending(true);
      await api.counselor.sendMessage({
        studentId: selectedStudentId,
        text: text.trim(),
      });
      setText("");
      loadMessages();
    } catch (err) {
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

  const selectedConv = conversations.find((c) => c.student._id === selectedStudentId);

  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Messages</h2>
        <p className="muted">Communicate with your assigned students.</p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "320px 1fr", gap: 14, minHeight: 500 }}>
        {/* Conversations List */}
        <Card className="cardPad" style={{ overflow: "auto", maxHeight: 600 }}>
          <div className="cardTitle" style={{ fontSize: 14 }}>Conversations</div>

          {loading ? (
            <div className="center mt16"><Spinner size={22} /></div>
          ) : conversations.length === 0 ? (
            <div className="muted mt12" style={{ fontSize: 13 }}>No students assigned yet.</div>
          ) : (
            <div className="mt12">
              {conversations.map((conv) => (
                <button
                  key={conv.student._id}
                  onClick={() => setSelectedStudentId(conv.student._id)}
                  type="button"
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "12px 10px",
                    borderRadius: 14,
                    border: "none",
                    background: conv.student._id === selectedStudentId ? "rgba(37,99,235,0.08)" : "transparent",
                    cursor: "pointer",
                    textAlign: "left",
                    transition: "background 0.15s ease",
                  }}
                >
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 999,
                      background: "linear-gradient(180deg, #111827, #0f172a)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "white",
                      fontWeight: 900,
                      fontSize: 13,
                      flexShrink: 0,
                    }}
                  >
                    {conv.student.fullName?.[0] || "?"}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="b" style={{ fontSize: 13 }}>{conv.student.fullName}</div>
                    <div className="muted tiny" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {conv.lastMessage?.text || "No messages yet"}
                    </div>
                  </div>
                  {conv.unreadCount > 0 && (
                    <span
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: 999,
                        background: "var(--blue)",
                        color: "white",
                        fontSize: 11,
                        fontWeight: 900,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      {conv.unreadCount}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </Card>

        {/* Chat Area */}
        <Card style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
          {!selectedStudentId ? (
            <div className="center muted" style={{ padding: 60 }}>
              <User size={40} style={{ opacity: 0.3, marginBottom: 12 }} />
              <div>Select a student to start messaging</div>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div
                style={{
                  padding: "14px 16px",
                  borderBottom: "1px solid rgba(11,18,32,0.08)",
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 999,
                    background: "linear-gradient(180deg, #111827, #0f172a)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "white",
                    fontWeight: 900,
                    fontSize: 12,
                  }}
                >
                  {selectedConv?.student?.fullName?.[0] || "?"}
                </div>
                <div>
                  <div className="b" style={{ fontSize: 14 }}>{selectedConv?.student?.fullName || "Student"}</div>
                  <div className="muted tiny">{selectedConv?.student?.email}</div>
                </div>
              </div>

              {/* Messages */}
              <div
                style={{
                  flex: 1,
                  overflowY: "auto",
                  padding: "16px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  minHeight: 300,
                  maxHeight: 400,
                }}
              >
                {msgsLoading ? (
                  <div className="center"><Spinner size={22} /></div>
                ) : messages.length === 0 ? (
                  <div className="center muted" style={{ padding: 40 }}>No messages yet. Start the conversation!</div>
                ) : (
                  messages.map((msg, i) => {
                    const isMine = msg.senderRole === "COUNSELOR";
                    const time = new Date(msg.createdAt).toLocaleTimeString("en-US", {
                      hour: "2-digit",
                      minute: "2-digit",
                    });
                    return (
                      <motion.div
                        key={msg._id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.02 }}
                        style={{
                          alignSelf: isMine ? "flex-end" : "flex-start",
                          maxWidth: "75%",
                        }}
                      >
                        <div
                          style={{
                            padding: "10px 14px",
                            borderRadius: isMine ? "16px 16px 4px 16px" : "16px 16px 16px 4px",
                            background: isMine
                              ? "linear-gradient(180deg, rgba(37,99,235,0.9), rgba(29,78,216,0.9))"
                              : "rgba(11,18,32,0.05)",
                            color: isMine ? "white" : "inherit",
                            fontSize: 14,
                            lineHeight: 1.5,
                          }}
                        >
                          {msg.text}
                        </div>
                        <div className="muted tiny" style={{ marginTop: 4, textAlign: isMine ? "right" : "left" }}>
                          {time}
                        </div>
                      </motion.div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Input */}
              <div
                style={{
                  padding: "12px 16px",
                  borderTop: "1px solid rgba(11,18,32,0.08)",
                  display: "flex",
                  gap: 10,
                  alignItems: "flex-end",
                }}
              >
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Type a message..."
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
                <Button
                  onClick={handleSend}
                  disabled={sending || !text.trim()}
                  style={{ padding: "10px 16px", flexShrink: 0 }}
                >
                  {sending ? <Spinner size={16} /> : <Send size={16} />}
                </Button>
              </div>
            </>
          )}
        </Card>
      </div>
    </>
  );
}
