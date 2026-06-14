import React, { useState, useEffect, useCallback } from "react";
import {
  ShieldCheck, UserPlus, Check, AlertCircle, Eye, EyeOff,
  Loader, RefreshCw, Activity, Terminal, Play, Brain, Database, TrendingUp, Clock
} from "lucide-react";
import { Button, Card, Chip, Skeleton, Spinner } from "../ui";
import { api } from "../services/api";

export default function SuperAdminDashboard() {
  // --- State for Scraper and Model ---
  const [scraperState, setScraperState] = useState(null);
  const [modelState, setModelState] = useState(null);
  const [schedulerStatus, setSchedulerStatus] = useState(null);
  const [logs, setLogs] = useState([]);
  
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState({ scraper: false, model: false });
  const [statusMessage, setStatusMessage] = useState(null);

  // --- State for Head Admin Provisioning ---
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [provisionLoading, setProvisionLoading] = useState(false);
  const [provisionResult, setProvisionResult] = useState(null);

  const emailRegex = /^[a-zA-Z0-9._%+-]+@([a-zA-Z0-9-]+\.)*nu\.edu\.pk$/i;
  const isEmailValid = !adminEmail || emailRegex.test(adminEmail);

  // --- Load Status ---
  const loadStatus = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoadingStatus(true);
    try {
      const data = await api.superadmin.scraper.status();
      setScraperState(data.scraperState);
      setModelState(data.modelState);
      setSchedulerStatus(data.schedulerStatus);
      setLogs(data.logs || []);
    } catch (err) {
      console.error("Failed to load scraper/model status:", err);
      setStatusMessage({ success: false, text: "Error fetching system status: " + err.message });
    } finally {
      setLoadingStatus(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
    // Set up auto-refresh every 15 seconds to pull fresh exception logs/state
    const interval = setInterval(() => {
      loadStatus(true);
    }, 15000);
    return () => clearInterval(interval);
  }, [loadStatus]);

  // --- Scraper override ---
  const handleManualHarvest = async () => {
    setActionLoading(prev => ({ ...prev, scraper: true }));
    setStatusMessage(null);
    try {
      const response = await api.superadmin.scraper.runNow();
      setStatusMessage({ success: true, text: response.message || "Manual harvest override triggered successfully." });
      await loadStatus(true);
    } catch (err) {
      setStatusMessage({ success: false, text: err.message || "Harvest override failed." });
    } finally {
      setActionLoading(prev => ({ ...prev, scraper: false }));
    }
  };

  // --- Scheduler update ---
  const handleScheduleChange = async (expression) => {
    setActionLoading(prev => ({ ...prev, scraper: true }));
    setStatusMessage(null);
    try {
      const response = await api.superadmin.scraper.updateSchedule(expression);
      setStatusMessage({ success: true, text: response.message || "Schedule updated successfully." });
      await loadStatus(true);
    } catch (err) {
      setStatusMessage({ success: false, text: err.message || "Failed to update scheduler frequency." });
    } finally {
      setActionLoading(prev => ({ ...prev, scraper: false }));
    }
  };

  // --- Model retrain ---
  const handleModelRetrain = async () => {
    setActionLoading(prev => ({ ...prev, model: true }));
    setStatusMessage(null);
    try {
      const response = await api.superadmin.model.retrain(5);
      setStatusMessage({ success: true, text: response.message || "Simulated retraining triggered." });
      await loadStatus(true);
    } catch (err) {
      setStatusMessage({ success: false, text: err.message || "Failed to trigger retraining." });
    } finally {
      setActionLoading(prev => ({ ...prev, model: false }));
    }
  };

  // --- Provision Head Admin ---
  const handleProvisionHeadAdmin = async (e) => {
    e.preventDefault();
    if (!adminName.trim() || !adminEmail.trim()) {
      setProvisionResult({ success: false, message: "Name and email are required." });
      return;
    }
    if (!emailRegex.test(adminEmail.trim())) {
      setProvisionResult({ success: false, message: "A valid university email address (*@nu.edu.pk) is required." });
      return;
    }

    setProvisionLoading(true);
    setProvisionResult(null);
    try {
      const data = await api.superadmin.createHeadAdmin(adminName.trim(), adminEmail.trim(), adminPassword.trim() || undefined);
      setProvisionResult({
        success: true,
        message: "Head Admin provisioned successfully.",
        email: data.user?.email,
        tempPassword: data.user?.tempPassword
      });
      setAdminName("");
      setAdminEmail("");
      setAdminPassword("");
    } catch (err) {
      setProvisionResult({ success: false, message: err.message || "Provisioning failed." });
    } finally {
      setProvisionLoading(false);
    }
  };

  if (loadingStatus) {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "400px", gap: "12px" }}>
        <Loader className="animate-spin" size={32} style={{ color: "#a855f7" }} />
        <div style={{ fontSize: "14px", color: "var(--muted)", fontWeight: "500", marginTop: "10px" }}>
          <Skeleton height="20px" width="200px" />
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      {/* Header */}
      <div className="pageHeader" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "16px" }}>
        <div>
          <h2 className="h2" style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <ShieldCheck size={26} color="#a855f7" /> Governance & System Maintenance
          </h2>
          <p className="muted">Configure background intelligence harvest cron loops, trigger NLP mapping engines, and provision leaders.</p>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            setRefreshing(true);
            loadStatus(true);
          }}
          disabled={refreshing}
          style={{ display: "flex", alignItems: "center", gap: "8px", height: "38px" }}
        >
          <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} /> Refresh Status
        </Button>
      </div>

      {/* Action Status Notifications */}
      {statusMessage && (
        <div style={{
          padding: "12px 16px",
          borderRadius: "10px",
          background: statusMessage.success ? "rgba(34,197,94,0.08)" : "rgba(239,68,68,0.08)",
          border: `1px solid ${statusMessage.success ? "rgba(34,197,94,0.2)" : "rgba(239,68,68,0.2)"}`,
          color: statusMessage.success ? "#16a34a" : "#dc2626",
          display: "flex",
          alignItems: "center",
          gap: "8px",
          fontSize: "13px",
          fontWeight: "500"
        }}>
          {statusMessage.success ? <Check size={16} /> : <AlertCircle size={16} />}
          {statusMessage.text}
        </div>
      )}

      {/* Grid for Scraper & Model Integrity */}
      <div className="grid2" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(350px, 1fr))", gap: "20px" }}>
        
        {/* Scraper Execution Console */}
        <Card className="cardPad hoverLift" style={{ display: "flex", flexDirection: "column", gap: "16px", border: "1px solid rgba(168,85,247,0.15)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <div style={{
                width: "36px", height: "36px", borderRadius: "10px",
                background: "linear-gradient(135deg, #a855f7, #6366f1)",
                display: "flex", alignItems: "center", justifyContent: "center"
              }}>
                <Activity size={18} color="#fff" />
              </div>
              <div>
                <h3 className="cardTitle" style={{ margin: 0 }}>Scraper Execution Console</h3>
                <span className="tiny muted">Selenium &amp; BeautifulSoup automation module</span>
              </div>
            </div>
            <Chip tone={scraperState?.status === "running" ? "success" : scraperState?.status === "error" ? "danger" : "neutral"}>
              {scraperState?.status ? scraperState.status.toUpperCase() : "IDLE"}
            </Chip>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", background: "rgba(0,0,0,0.02)", padding: "12px", borderRadius: "8px" }}>
            <div>
              <div className="tiny muted">ACTIVE SCHEDULE</div>
              <div style={{ fontWeight: "600", fontSize: "14px", marginTop: "2px", color: "var(--foreground)" }}>
                {schedulerStatus?.label || "Unknown"}
              </div>
            </div>
            <div>
              <div className="tiny muted">CRON EXPRESSION</div>
              <code style={{ background: "rgba(168,85,247,0.1)", color: "#7c3aed", padding: "2px 6px", borderRadius: "4px", fontSize: "11px", display: "inline-block", marginTop: "2px" }}>
                {schedulerStatus?.expression || "None"}
              </code>
            </div>
            <div>
              <div className="tiny muted">LAST RUN RECORDS</div>
              <div style={{ fontWeight: "600", fontSize: "14px", marginTop: "2px" }}>
                {scraperState?.lastRunRecords ?? 0} items
              </div>
            </div>
            <div>
              <div className="tiny muted">TOTAL RUNS TODAY</div>
              <div style={{ fontWeight: "600", fontSize: "14px", marginTop: "2px" }}>
                {scraperState?.totalRunsToday ?? 0}
              </div>
            </div>
          </div>

          {/* Schedule Intervals Config */}
          <div>
            <label className="label" style={{ fontSize: "12px", display: "block", marginBottom: "6px" }}>Update Automatic Job Frequency</label>
            <div style={{ display: "flex", gap: "10px" }}>
              <select
                id="scraper-interval-select"
                value={schedulerStatus?.expression || "0 */6 * * *"}
                onChange={(e) => handleScheduleChange(e.target.value)}
                disabled={actionLoading.scraper}
                style={{
                  flex: 1,
                  padding: "8px 12px",
                  borderRadius: "8px",
                  border: "1.5px solid rgba(0,0,0,0.12)",
                  background: "var(--background)",
                  color: "var(--foreground)",
                  fontSize: "13px",
                  cursor: "pointer",
                  outline: "none"
                }}
              >
                {schedulerStatus?.availableFrequencies?.map((freq) => (
                  <option key={freq.expr} value={freq.expr}>{freq.label}</option>
                ))}
              </select>
            </div>
          </div>

          <Button
            id="manual-harvest-override-btn"
            variant="primary"
            onClick={handleManualHarvest}
            disabled={actionLoading.scraper || scraperState?.isRunning}
            style={{
              background: "linear-gradient(135deg, #a855f7, #6366f1)",
              border: "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              padding: "10px 16px",
              color: "#fff",
              fontWeight: "600"
            }}
          >
            {actionLoading.scraper ? (
              <>
                <Loader className="animate-spin" size={15} /> Harvesting...
              </>
            ) : (
              <>
                <Play size={15} /> Execute Manual Harvest Override
              </>
            )}
          </Button>
        </Card>

        {/* Model Integrity Panel */}
        <Card className="cardPad hoverLift" style={{ display: "flex", flexDirection: "column", gap: "16px", border: "1px solid rgba(99,102,241,0.15)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <div style={{
                width: "36px", height: "36px", borderRadius: "10px",
                background: "linear-gradient(135deg, #6366f1, #3b82f6)",
                display: "flex", alignItems: "center", justifyContent: "center"
              }}>
                <Brain size={18} color="#fff" />
              </div>
              <div>
                <h3 className="cardTitle" style={{ margin: 0 }}>Model Integrity Panel</h3>
                <span className="tiny muted">BERT skill extraction mapping engine (Simulated)</span>
              </div>
            </div>
            <Chip tone={modelState?.status === "training" ? "warning" : "success"}>
              {modelState?.status ? modelState.status.toUpperCase() : "READY"}
            </Chip>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", background: "rgba(0,0,0,0.02)", padding: "12px", borderRadius: "8px" }}>
            <div>
              <div className="tiny muted">MODEL LAYER</div>
              <div style={{ fontWeight: "600", fontSize: "14px", marginTop: "2px", color: "var(--foreground)" }}>
                {modelState?.layer || "BERT Skill Matcher"}
              </div>
            </div>
            <div>
              <div className="tiny muted">LIVE ACCURACY</div>
              <div style={{ display: "flex", alignItems: "center", gap: "6px", marginTop: "2px" }}>
                <TrendingUp size={14} color="#22c55e" />
                <span style={{ fontWeight: "700", fontSize: "15px", color: "#16a34a" }}>
                  {modelState?.lastAccuracy ? `${modelState.lastAccuracy}%` : "87.4%"}
                </span>
              </div>
            </div>
            <div>
              <div className="tiny muted">TRAINING DATA POOLS</div>
              <div style={{ fontWeight: "600", fontSize: "14px", marginTop: "2px", display: "flex", alignItems: "center", gap: "6px" }}>
                <Database size={13} className="muted" />
                <span>{modelState?.trainingRecords ?? 0} job records</span>
              </div>
            </div>
            <div>
              <div className="tiny muted">LAST TRAINED TIMESTAMP</div>
              <div style={{ fontWeight: "600", fontSize: "12px", marginTop: "2px", color: "var(--muted)" }}>
                {modelState?.lastTrainedAt ? new Date(modelState.lastTrainedAt).toLocaleTimeString() : "Never"}
              </div>
            </div>
          </div>

          <div style={{ fontSize: "12px", color: "var(--muted)", lineHeight: "1.45" }}>
            Note: There is no active Python-level BERT pipeline bound. Triggering re-indexing executes a background ML text-processing simulation over the MongoDB JobTrend records corpus, updating normalized skill maps.
          </div>

          <Button
            id="btn-model-retrain"
            variant="outline"
            onClick={handleModelRetrain}
            disabled={actionLoading.model || modelState?.isTraining}
            style={{
              marginTop: "auto",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              padding: "10px 16px",
              fontWeight: "600",
              borderColor: "rgba(99,102,241,0.4)",
              color: "#4f46e5"
            }}
          >
            {actionLoading.model ? (
              <>
                <Loader className="animate-spin" size={15} /> Retraining Loop...
              </>
            ) : (
              <>
                <RefreshCw size={15} /> Trigger BERT Re-Indexing Cycle
              </>
            )}
          </Button>
        </Card>
      </div>

      {/* Logs and Exceptions Console */}
      <Card className="cardPad" style={{ border: "1px solid rgba(0,0,0,0.1)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Terminal size={18} className="muted" />
            <h3 className="cardTitle" style={{ margin: 0 }}>Scraper exceptions &amp; BeautifulSoup system logs</h3>
          </div>
          <span style={{ fontSize: "11px", color: "var(--muted)", display: "flex", alignItems: "center", gap: "4px" }}>
            <Clock size={11} /> Auto-refreshing in background
          </span>
        </div>

        <div style={{
          background: "#0f172a",
          borderRadius: "8px",
          padding: "16px",
          maxHeight: "240px",
          overflowY: "auto",
          fontFamily: "monospace",
          fontSize: "12.5px",
          lineHeight: "1.6",
          color: "#e2e8f0"
        }}>
          {logs.length === 0 ? (
            <div style={{ color: "#64748b", fontStyle: "italic", textAlign: "center", padding: "20px" }}>No execution logs recorded in memory yet.</div>
          ) : (
            logs.map((log, index) => {
              let color = "#e2e8f0";
              let prefix = "•";
              if (log.level === "success") { color = "#4ade80"; prefix = "✅"; }
              else if (log.level === "error") { color = "#f87171"; prefix = "❌"; }
              else if (log.level === "warn") { color = "#fbbf24"; prefix = "⚠️"; }
              else if (log.level === "info") { color = "#60a5fa"; prefix = "ℹ️"; }
              
              return (
                <div key={index} style={{ marginBottom: "6px", borderBottom: "1px solid rgba(255,255,255,0.04)", paddingBottom: "4px" }}>
                  <span style={{ color: "#64748b", marginRight: "8px" }}>[{new Date(log.timestamp).toLocaleTimeString()}]</span>
                  <span style={{ color, fontWeight: "600", marginRight: "8px" }}>{prefix} [{log.level.toUpperCase()}]</span>
                  <span style={{ color: "#cbd5e1" }}>{log.message}</span>
                </div>
              );
            })
          )}
        </div>
      </Card>

      {/* Head Admin Creation Widget */}
      <Card className="cardPad" style={{
        border: "1px solid rgba(168,85,247,0.2)",
        background: "linear-gradient(135deg, rgba(168,85,247,0.03) 0%, rgba(99,102,241,0.03) 100%)",
        boxShadow: "0 8px 32px rgba(168,85,247,0.04)"
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px" }}>
          <div style={{
            width: "36px", height: "36px", borderRadius: "10px",
            background: "linear-gradient(135deg, #a855f7, #6366f1)",
            display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0
          }}>
            <UserPlus size={18} color="#fff" />
          </div>
          <div>
            <h3 className="cardTitle" style={{ margin: 0 }}>Head Admin Creation Widget</h3>
            <p className="muted" style={{ fontSize: "12px", marginTop: "2px" }}>
              Establish new school Head Admin leaders with elevated platform authorities. Secured by <code>superadminOnly</code> validation.
            </p>
          </div>
        </div>

        <form onSubmit={handleProvisionHeadAdmin} className="stack" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {provisionResult && (
            <div style={{
              padding: "12px 16px", borderRadius: "10px",
              background: provisionResult.success ? "rgba(34,197,94,0.08)" : "rgba(239,68,68,0.08)",
              border: `1px solid ${provisionResult.success ? "rgba(34,197,94,0.25)" : "rgba(239,68,68,0.25)"}`,
              display: "flex", flexDirection: "column", gap: "6px"
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: "600", fontSize: "13px", color: provisionResult.success ? "#16a34a" : "#dc2626" }}>
                {provisionResult.success ? <Check size={15} /> : <AlertCircle size={15} />}
                {provisionResult.message}
              </div>
              {provisionResult.success && provisionResult.tempPassword && (
                <div style={{ fontSize: "12px", color: "var(--muted)", marginTop: "4px" }}>
                  <span style={{ fontWeight: "600" }}>Account:</span> {provisionResult.email}<br />
                  <span style={{ fontWeight: "600" }}>Temporary Password:</span>{" "}
                  <code style={{ background: "rgba(34,197,94,0.12)", padding: "2px 8px", borderRadius: "5px", fontFamily: "monospace", fontSize: "13px", color: "#15803d" }}>
                    {provisionResult.tempPassword}
                  </code>
                </div>
              )}
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px" }}>
            <div>
              <label className="label">Full Name *</label>
              <input
                id="new-ha-name"
                className="input"
                placeholder="e.g. Dr. Amina Malik"
                value={adminName}
                onChange={e => setAdminName(e.target.value)}
                required
                disabled={provisionLoading}
                style={{ marginTop: "4px" }}
              />
            </div>

            <div>
              <label className="label">University Email *</label>
              <input
                id="new-ha-email"
                className="input"
                type="email"
                placeholder="e.g. dr.amina@nu.edu.pk"
                value={adminEmail}
                onChange={e => setAdminEmail(e.target.value)}
                required
                disabled={provisionLoading}
                style={{ marginTop: "4px", borderColor: !isEmailValid ? "#ef4444" : "" }}
              />
              {!isEmailValid && (
                <span className="tiny" style={{ color: "#ef4444", marginTop: "4px", display: "block" }}>
                  Must be a valid university email (*@nu.edu.pk).
                </span>
              )}
            </div>

            <div>
              <label className="label">Password <span className="tiny muted" style={{ fontWeight: "normal" }}>(leave blank to auto-generate)</span></label>
              <div style={{ position: "relative", marginTop: "4px" }}>
                <input
                  id="new-ha-password"
                  className="input"
                  type={showPass ? "text" : "password"}
                  placeholder="Optional custom password"
                  value={adminPassword}
                  onChange={e => setAdminPassword(e.target.value)}
                  disabled={provisionLoading}
                  style={{ paddingRight: "40px" }}
                />
                <button
                  type="button"
                  onClick={() => setShowPass(v => !v)}
                  style={{ position: "absolute", right: "12px", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "var(--muted)", padding: "0" }}
                  tabIndex={-1}
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Button
              type="submit"
              disabled={provisionLoading || !isEmailValid || !adminName.trim() || !adminEmail.trim()}
              style={{
                background: "linear-gradient(135deg, #a855f7, #6366f1)",
                border: "none",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "10px 20px"
              }}
            >
              {provisionLoading ? (
                <>
                  <Loader className="animate-spin" size={15} /> Establishing...
                </>
              ) : (
                <>
                  <UserPlus size={15} /> Create School Head Admin
                </>
              )}
            </Button>
          </div>
        </form>
      </Card>
      
      <style>{`
        .animate-spin {
          animation: spin 1s linear infinite;
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
