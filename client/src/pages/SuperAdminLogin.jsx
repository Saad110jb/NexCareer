import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  ShieldCheck, Mail, Lock, ArrowRight, ChevronLeft,
  Eye, EyeOff, AlertTriangle, Globe, Activity, Key,
} from "lucide-react";
import { useAuth } from "../App";

const securityItems = [
  "End-to-end encrypted sessions",
  "Hardware-bound JWT rotation",
  "Real-time audit trail logging",
  "IP allowlist enforcement",
  "NoSQL injection prevention",
  "Rate-limited login attempts",
];

function LiveClock() {
  const [time, setTime] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="sa-clock">
      {time.toLocaleTimeString("en-PK", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
    </span>
  );
}

export default function SuperAdminLogin() {
  const auth = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("superadmin@nu.edu.pk");
  const [password, setPassword] = useState("password123");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [secIdx, setSecIdx] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setSecIdx((p) => (p + 1) % securityItems.length), 2400);
    return () => clearInterval(t);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await auth.login(email, password);
    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="sa-root">
      {/* Cosmic background layers */}
      <div className="sa-bg-layer1" />
      <div className="sa-bg-layer2" />
      <div className="sa-bg-stars" />

      {/* Floating particles */}
      {[...Array(6)].map((_, i) => (
        <div key={i} className={`sa-particle sa-particle-${i}`} />
      ))}

      {/* TOP STATUS BAR */}
      <div className="sa-statusbar">
        <div className="sa-sb-left">
          <div className="sa-sb-dot" />
          <span>SECURE CHANNEL ACTIVE</span>
        </div>
        <div className="sa-sb-center">
          <Globe size={12} />
          NexCareer Governance Suite · v2.0
        </div>
        <div className="sa-sb-right">
          <Activity size={12} />
          <LiveClock />
        </div>
      </div>

      {/* MAIN LAYOUT */}
      <div className="sa-layout">
        {/* LEFT — Dark vault panel */}
        <motion.div
          className="sa-vault"
          initial={{ opacity: 0, x: -30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.7 }}
        >
          <button className="sa-back" onClick={() => navigate("/login")} type="button">
            <ChevronLeft size={14} /> All Portals
          </button>

          {/* Vault icon */}
          <div className="sa-vault-icon-wrap">
            <div className="sa-vault-ring sa-vault-ring-3" />
            <div className="sa-vault-ring sa-vault-ring-2" />
            <div className="sa-vault-ring sa-vault-ring-1" />
            <div className="sa-vault-icon">
              <ShieldCheck size={32} color="white" />
            </div>
          </div>

          <div className="sa-vault-title">SUPER ADMIN<br />SECURE VAULT</div>
          <div className="sa-vault-sub">
            Highest privilege access level. All actions are immutably recorded in the audit chain.
          </div>

          {/* Rotating security features */}
          <div className="sa-security-ticker">
            <Key size={13} />
            <AnimatePresence mode="wait">
              <motion.span
                key={secIdx}
                className="sa-ticker-text"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.3 }}
              >
                {securityItems[secIdx]}
              </motion.span>
            </AnimatePresence>
          </div>

          {/* Security checklist */}
          <div className="sa-checklist">
            {securityItems.map((item, i) => (
              <div key={i} className="sa-check-item">
                <div className="sa-check-icon">✓</div>
                <span>{item}</span>
              </div>
            ))}
          </div>

          {/* Warning */}
          <div className="sa-warning">
            <AlertTriangle size={13} />
            <span>Unauthorized access attempts are prosecutable under institutional policy.</span>
          </div>
        </motion.div>

        {/* RIGHT — Login form */}
        <motion.div
          className="sa-form-panel"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
        >
          {/* Form card with glowing border */}
          <div className="sa-card">
            <div className="sa-card-glow" />

            <div className="sa-card-head">
              <div className="sa-head-shield">
                <ShieldCheck size={20} color="#a855f7" />
              </div>
              <div>
                <div className="sa-head-title">Super Admin Access</div>
                <div className="sa-head-sub">Identity verification required</div>
              </div>
            </div>

            <div className="sa-divider">
              <span>Enter credentials to proceed</span>
            </div>

            <AnimatePresence>
              {error && (
                <motion.div className="sa-error" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <AlertTriangle size={14} />
                  {error}
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={handleSubmit} className="sa-form">
              <div className="sa-field">
                <label className="sa-label">
                  <Mail size={12} /> ADMIN EMAIL ADDRESS
                </label>
                <div className="sa-iw">
                  <input
                    className="sa-inp"
                    type="email"
                    placeholder="superadmin@institution.edu.pk"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    required
                    disabled={loading}
                    maxLength={100}
                  />
                </div>
              </div>

              <div className="sa-field">
                <label className="sa-label">
                  <Lock size={12} /> SECURE PASSPHRASE
                </label>
                <div className="sa-iw">
                  <input
                    className="sa-inp"
                    type={showPass ? "text" : "password"}
                    placeholder="••••••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    required
                    disabled={loading}
                    minLength={8}
                    maxLength={64}
                  />
                  <button type="button" className="sa-eye" onClick={() => setShowPass(!showPass)} tabIndex={-1}>
                    {showPass ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              {/* Quick account selector */}
              <div className="sa-accounts">
                <div className="sa-acc-label">Quick Select:</div>
                <div className="sa-acc-row">
                  {[
                    { label: "superadmin", email: "superadmin@nu.edu.pk" },
                    { label: "dev-root", email: "dev-root@nexcareer.com" },
                  ].map((a) => (
                    <button
                      key={a.email}
                      type="button"
                      className={`sa-acc-chip ${email === a.email ? "sa-acc-active" : ""}`}
                      onClick={() => { setEmail(a.email); setPassword("password123"); }}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>

              <motion.button
                className="sa-submit"
                type="submit"
                disabled={loading}
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
              >
                {loading ? (
                  <span className="sa-spin" />
                ) : (
                  <>
                    <ShieldCheck size={17} />
                    <span>Authenticate &amp; Enter</span>
                    <ArrowRight size={17} />
                  </>
                )}
              </motion.button>
            </form>

            <div className="sa-card-foot">
              <div className="sa-foot-line">
                <div className="sa-foot-dot" />
                Session encrypted · Audit logged · Zero trust enforcement
              </div>
              <div className="sa-foot-note">
                Super Admin credentials are provisioned by the system. <br />
                Contact your infrastructure team if access is unavailable.
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=JetBrains+Mono:wght@400;600&display=swap');

        .sa-root {
          min-height: 100vh;
          font-family: 'Inter', sans-serif;
          position: relative;
          overflow: hidden;
          background: #030712;
        }
        .sa-bg-layer1 {
          position: absolute; inset: 0;
          background: radial-gradient(ellipse 1000px 700px at 60% 50%, rgba(88,28,135,0.22), transparent 70%);
        }
        .sa-bg-layer2 {
          position: absolute; inset: 0;
          background:
            radial-gradient(ellipse 600px 400px at 10% 80%, rgba(168,85,247,0.12), transparent 60%),
            radial-gradient(ellipse 500px 350px at 90% 10%, rgba(139,92,246,0.1), transparent 60%);
        }
        .sa-bg-stars {
          position: absolute; inset: 0;
          background-image: radial-gradient(1px 1px at 25% 35%, rgba(255,255,255,0.15) 0%, transparent 100%),
            radial-gradient(1px 1px at 75% 65%, rgba(255,255,255,0.12) 0%, transparent 100%),
            radial-gradient(1px 1px at 50% 20%, rgba(255,255,255,0.1) 0%, transparent 100%),
            radial-gradient(1px 1px at 80% 85%, rgba(255,255,255,0.08) 0%, transparent 100%),
            radial-gradient(1px 1px at 15% 70%, rgba(255,255,255,0.1) 0%, transparent 100%);
        }
        .sa-particle {
          position: absolute;
          border-radius: 50%;
          background: rgba(168,85,247,0.15);
          animation: saFloat 15s ease-in-out infinite;
        }
        .sa-particle-0 { width: 4px; height: 4px; top: 15%; left: 30%; animation-delay: 0s; }
        .sa-particle-1 { width: 6px; height: 6px; top: 65%; left: 70%; animation-delay: -3s; }
        .sa-particle-2 { width: 3px; height: 3px; top: 40%; left: 15%; animation-delay: -6s; }
        .sa-particle-3 { width: 5px; height: 5px; top: 80%; left: 45%; animation-delay: -9s; }
        .sa-particle-4 { width: 4px; height: 4px; top: 25%; left: 85%; animation-delay: -12s; }
        .sa-particle-5 { width: 7px; height: 7px; top: 55%; left: 55%; animation-delay: -4s; }
        @keyframes saFloat {
          0%,100% { transform: translateY(0) translateX(0); opacity: 0.3; }
          33% { transform: translateY(-30px) translateX(15px); opacity: 1; }
          66% { transform: translateY(20px) translateX(-10px); opacity: 0.6; }
        }

        /* STATUS BAR */
        .sa-statusbar {
          position: relative; z-index: 10;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 32px;
          background: rgba(3,7,18,0.9);
          border-bottom: 1px solid rgba(168,85,247,0.15);
          font-size: 11px;
          font-weight: 600;
          letter-spacing: 0.05em;
          color: rgba(168,85,247,0.8);
          font-family: 'JetBrains Mono', monospace;
        }
        .sa-sb-left, .sa-sb-right {
          display: flex; align-items: center; gap: 8px;
          color: rgba(168,85,247,0.65);
        }
        .sa-sb-center {
          display: flex; align-items: center; gap: 6px;
          color: rgba(255,255,255,0.5);
        }
        .sa-sb-dot {
          width: 7px; height: 7px; border-radius: 50%;
          background: #a855f7;
          box-shadow: 0 0 6px #a855f7;
          animation: sablink 1.5s ease-in-out infinite;
        }
        @keyframes sablink { 0%,100%{opacity:1} 50%{opacity:0.3} }
        .sa-clock { font-variant-numeric: tabular-nums; color: #c084fc; }

        /* LAYOUT */
        .sa-layout {
          position: relative; z-index: 1;
          display: grid;
          grid-template-columns: 1fr 1fr;
          min-height: calc(100vh - 41px);
        }

        /* VAULT PANEL */
        .sa-vault {
          padding: 48px 52px;
          display: flex;
          flex-direction: column;
          gap: 24px;
          color: white;
          border-right: 1px solid rgba(168,85,247,0.12);
        }
        .sa-back {
          display: flex;
          align-items: center;
          gap: 6px;
          background: rgba(168,85,247,0.08);
          border: 1px solid rgba(168,85,247,0.15);
          color: rgba(168,85,247,0.7);
          border-radius: 999px;
          padding: 7px 14px;
          font-size: 12px;
          font-weight: 500;
          cursor: pointer;
          width: fit-content;
          transition: all 0.2s;
          font-family: 'Inter', sans-serif;
        }
        .sa-back:hover { background: rgba(168,85,247,0.15); color: #c084fc; transform: translateX(-2px); }
        .sa-vault-icon-wrap {
          position: relative;
          width: 100px; height: 100px;
          display: flex; align-items: center; justify-content: center;
        }
        .sa-vault-ring {
          position: absolute;
          border-radius: 50%;
          border: 1px solid rgba(168,85,247,0.2);
          animation: saRingPulse 3s ease-in-out infinite;
        }
        .sa-vault-ring-1 { width: 100%; height: 100%; animation-delay: 0s; }
        .sa-vault-ring-2 { width: 78%; height: 78%; animation-delay: -1s; border-color: rgba(168,85,247,0.3); }
        .sa-vault-ring-3 { width: 56%; height: 56%; animation-delay: -2s; border-color: rgba(168,85,247,0.5); }
        @keyframes saRingPulse { 0%,100%{opacity:0.4;transform:scale(1)} 50%{opacity:1;transform:scale(1.03)} }
        .sa-vault-icon {
          width: 54px; height: 54px;
          border-radius: 50%;
          background: linear-gradient(135deg, #7c3aed, #a855f7);
          display: flex; align-items: center; justify-content: center;
          box-shadow: 0 0 32px rgba(168,85,247,0.45);
          z-index: 1;
        }
        .sa-vault-title {
          font-size: 28px;
          font-weight: 800;
          letter-spacing: 0.05em;
          font-family: 'JetBrains Mono', monospace;
          color: rgba(255,255,255,0.9);
          line-height: 1.2;
        }
        .sa-vault-sub {
          font-size: 14px;
          color: rgba(255,255,255,0.5);
          line-height: 1.6;
          max-width: 44ch;
        }
        .sa-security-ticker {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px 14px;
          border-radius: 10px;
          background: rgba(168,85,247,0.08);
          border: 1px solid rgba(168,85,247,0.15);
          font-size: 13px;
          color: #c084fc;
          font-weight: 500;
          min-height: 42px;
        }
        .sa-ticker-text { flex: 1; }
        .sa-checklist { display: flex; flex-direction: column; gap: 8px; }
        .sa-check-item {
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 13px;
          color: rgba(255,255,255,0.6);
        }
        .sa-check-icon {
          width: 18px; height: 18px;
          border-radius: 50%;
          background: rgba(168,85,247,0.15);
          border: 1px solid rgba(168,85,247,0.3);
          display: flex; align-items: center; justify-content: center;
          font-size: 10px;
          color: #a855f7;
          flex-shrink: 0;
          font-weight: 700;
        }
        .sa-warning {
          display: flex;
          align-items: flex-start;
          gap: 8px;
          font-size: 12px;
          color: rgba(251,191,36,0.7);
          background: rgba(251,191,36,0.04);
          border: 1px solid rgba(251,191,36,0.12);
          border-radius: 10px;
          padding: 10px 12px;
          line-height: 1.5;
        }

        /* FORM PANEL */
        .sa-form-panel {
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 48px 40px;
        }
        .sa-card {
          width: min(440px, 100%);
          position: relative;
          border-radius: 24px;
          background: rgba(15,12,28,0.95);
          border: 1px solid rgba(168,85,247,0.2);
          padding: 32px;
          box-shadow: 0 0 60px rgba(168,85,247,0.1), 0 30px 80px rgba(0,0,0,0.6);
          backdrop-filter: blur(20px);
          overflow: hidden;
        }
        .sa-card-glow {
          position: absolute;
          top: -50%; left: -50%;
          width: 200%; height: 200%;
          background: radial-gradient(ellipse at 50% 0%, rgba(168,85,247,0.08), transparent 60%);
          pointer-events: none;
        }
        .sa-card-head {
          display: flex;
          align-items: center;
          gap: 14px;
          margin-bottom: 20px;
        }
        .sa-head-shield {
          width: 44px; height: 44px;
          border-radius: 14px;
          background: rgba(168,85,247,0.1);
          border: 1px solid rgba(168,85,247,0.2);
          display: flex; align-items: center; justify-content: center;
          flex-shrink: 0;
        }
        .sa-head-title {
          font-size: 18px;
          font-weight: 700;
          color: white;
          letter-spacing: -0.01em;
        }
        .sa-head-sub {
          font-size: 12px;
          color: rgba(168,85,247,0.6);
          margin-top: 3px;
          font-weight: 500;
        }
        .sa-divider {
          display: flex;
          align-items: center;
          gap: 12px;
          margin: 16px 0;
          font-size: 11px;
          font-weight: 600;
          color: rgba(255,255,255,0.25);
          text-transform: uppercase;
          letter-spacing: 0.06em;
        }
        .sa-divider::before, .sa-divider::after {
          content: '';
          flex: 1;
          height: 1px;
          background: rgba(168,85,247,0.12);
        }
        .sa-error {
          display: flex; align-items: center; gap: 8px;
          background: rgba(239,68,68,0.1);
          border: 1px solid rgba(239,68,68,0.2);
          color: #f87171;
          padding: 10px 14px;
          border-radius: 10px;
          font-size: 13px;
          font-weight: 500;
          margin-bottom: 16px;
        }
        .sa-form { display: flex; flex-direction: column; gap: 0; }
        .sa-field { margin-bottom: 16px; }
        .sa-label {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 10px;
          font-weight: 700;
          color: rgba(168,85,247,0.6);
          text-transform: uppercase;
          letter-spacing: 0.1em;
          margin-bottom: 8px;
          font-family: 'JetBrains Mono', monospace;
        }
        .sa-iw {
          display: flex;
          align-items: center;
          border: 1px solid rgba(168,85,247,0.2);
          background: rgba(255,255,255,0.03);
          border-radius: 12px;
          padding: 13px 14px;
          transition: all 0.2s;
        }
        .sa-iw:focus-within {
          border-color: rgba(168,85,247,0.5);
          background: rgba(168,85,247,0.05);
          box-shadow: 0 0 0 4px rgba(168,85,247,0.08), 0 0 20px rgba(168,85,247,0.08);
        }
        .sa-inp {
          flex: 1; border: none; outline: none; background: transparent;
          font-size: 14px; color: white; font-family: 'Inter', sans-serif;
        }
        .sa-inp::placeholder { color: rgba(255,255,255,0.25); }
        .sa-eye { color: rgba(168,85,247,0.5); border: none; background: none; cursor: pointer; display: flex; padding: 0; }
        .sa-eye:hover { color: #a855f7; }
        .sa-accounts {
          margin-bottom: 16px;
        }
        .sa-acc-label {
          font-size: 11px;
          font-weight: 600;
          color: rgba(168,85,247,0.55);
          text-transform: uppercase;
          letter-spacing: 0.06em;
          margin-bottom: 8px;
          font-family: 'JetBrains Mono', monospace;
        }
        .sa-acc-row { display: flex; gap: 8px; }
        .sa-acc-chip {
          font-size: 12px; font-weight: 600; color: rgba(168,85,247,0.7);
          border: 1px solid rgba(168,85,247,0.2);
          background: rgba(168,85,247,0.06);
          border-radius: 8px;
          padding: 6px 12px;
          cursor: pointer;
          font-family: 'JetBrains Mono', monospace;
          transition: all 0.2s;
        }
        .sa-acc-chip:hover { background: rgba(168,85,247,0.12); border-color: rgba(168,85,247,0.35); }
        .sa-acc-active { background: rgba(168,85,247,0.15); border-color: rgba(168,85,247,0.45); color: #c084fc; }
        .sa-submit {
          width: 100%;
          padding: 14px;
          border: none;
          border-radius: 14px;
          background: linear-gradient(135deg, #7c3aed, #a855f7);
          color: white;
          font-size: 15px;
          font-weight: 700;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          box-shadow: 0 8px 28px rgba(168,85,247,0.4), 0 0 0 1px rgba(168,85,247,0.15);
          transition: all 0.2s;
          font-family: 'Inter', sans-serif;
          letter-spacing: -0.01em;
        }
        .sa-submit:disabled { opacity: 0.6; cursor: not-allowed; }
        .sa-spin {
          width: 18px; height: 18px;
          border: 2px solid rgba(255,255,255,0.3);
          border-top-color: white;
          border-radius: 50%;
          animation: spin 0.7s linear infinite;
        }
        @keyframes spin { to { transform: rotate(360deg); } }
        .sa-card-foot { margin-top: 24px; }
        .sa-foot-line {
          display: flex; align-items: center; gap: 8px;
          font-size: 11px; color: rgba(168,85,247,0.5);
          justify-content: center; margin-bottom: 10px;
          font-family: 'JetBrains Mono', monospace;
        }
        .sa-foot-dot {
          width: 6px; height: 6px; border-radius: 50%;
          background: #a855f7;
          box-shadow: 0 0 8px rgba(168,85,247,0.6);
        }
        .sa-foot-note {
          font-size: 12px; color: rgba(255,255,255,0.3);
          text-align: center; line-height: 1.5;
        }

        @media (max-width: 900px) {
          .sa-layout { grid-template-columns: 1fr; }
          .sa-vault { display: none; }
          .sa-form-panel { min-height: calc(100vh - 41px); }
        }
      `}</style>
    </div>
  );
}
