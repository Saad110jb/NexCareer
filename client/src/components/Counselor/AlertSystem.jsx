import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, ShieldAlert, ArrowRight } from "lucide-react";
import { Card, Chip, Button, Spinner } from "../../ui";
import { api } from "../../services/api";
import toast from "react-hot-toast";

/**
 * Feature #6: Alert System
 * Flags students who may be struggling based on:
 * - Low test scores (proficiency < 70)
 * - Multiple skill gaps (>= 3)
 * - Low CGPA (< 2.0)
 */
export default function AlertSystem({ onSelectStudent }) {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadAlerts();
  }, []);

  const loadAlerts = async () => {
    try {
      setLoading(true);
      const data = await api.counselor.getAlerts();
      setAlerts(data.students || []);
    } catch (err) {
      toast.error("Failed to load alerts");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="center" style={{ padding: 60 }}>
        <Spinner size={32} />
        <div className="muted mt12">Scanning for at-risk students...</div>
      </div>
    );
  }

  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">
          <AlertTriangle size={24} style={{ verticalAlign: -4, marginRight: 8, color: "#dc2626" }} />
          Alert System
        </h2>
        <p className="muted">Students flagged as potentially struggling based on scores, skill gaps, and CGPA.</p>
      </div>

      {alerts.length === 0 ? (
        <Card className="cardPad" style={{ background: "rgba(34,197,94,0.06)" }}>
          <div className="center" style={{ padding: 40 }}>
            <div style={{ fontSize: 32, marginBottom: 8 }}>✅</div>
            <div className="b" style={{ fontSize: 16 }}>All Clear</div>
            <div className="muted mt8">No students are currently flagged as at-risk. Keep up the great mentorship!</div>
          </div>
        </Card>
      ) : (
        <>
          {/* Summary Bar */}
          <Card
            className="cardPad"
            style={{
              background: "linear-gradient(135deg, rgba(239,68,68,0.08), rgba(251,191,36,0.06))",
              borderColor: "rgba(239,68,68,0.2)",
            }}
          >
            <div className="rowBetween" style={{ alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 14,
                    background: "rgba(239,68,68,0.15)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <ShieldAlert size={22} style={{ color: "#dc2626" }} />
                </div>
                <div>
                  <div className="b" style={{ fontSize: 18 }}>
                    {alerts.length} Student{alerts.length !== 1 ? "s" : ""} At Risk
                  </div>
                  <div className="muted">
                    {alerts.filter((a) => a.severity === "HIGH").length} high severity · {alerts.filter((a) => a.severity === "MEDIUM").length} medium severity
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* Alert Cards */}
          <div className="grid3 mt16" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))" }}>
            {alerts.map((alert, i) => (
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
                      {alert.severity === "HIGH" ? "⚠ High Risk" : "⚡ Medium"}
                    </Chip>
                  </div>

                  {alert.cgpa > 0 && (
                    <div className="mt8" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span className="muted tiny">CGPA:</span>
                      <span className="b" style={{ color: alert.cgpa < 2.0 ? "#dc2626" : "inherit" }}>
                        {alert.cgpa.toFixed(2)}
                      </span>
                    </div>
                  )}

                  <div className="mt12">
                    {alert.reasons.map((reason, j) => (
                      <div
                        key={j}
                        className="notice mt6"
                        style={{
                          padding: "8px 10px",
                          background: alert.severity === "HIGH" ? "rgba(239,68,68,0.06)" : "rgba(251,191,36,0.06)",
                          borderRadius: 10,
                          fontSize: 13,
                        }}
                      >
                        {reason}
                      </div>
                    ))}
                  </div>

                  <div className="rowBetween mt16">
                    <Button
                      variant="outline"
                      style={{ fontSize: 12, padding: "8px 12px" }}
                      onClick={() => onSelectStudent && onSelectStudent(alert._id, "students")}
                    >
                      View Profile
                    </Button>
                    <Button
                      style={{ fontSize: 12, padding: "8px 12px" }}
                      onClick={() => onSelectStudent && onSelectStudent(alert._id, "notes")}
                    >
                      Add Note <ArrowRight size={14} style={{ marginLeft: 4 }} />
                    </Button>
                  </div>
                </Card>
              </motion.div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
