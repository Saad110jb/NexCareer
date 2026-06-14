import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  UserCog, Mail, Lock, User, ArrowRight, ChevronLeft,
  BarChart3, Users, Settings, Eye, EyeOff, ShieldCheck, ClipboardList,
} from "lucide-react";
import { useAuth } from "../App";

const capabilities = [
  { icon: <Users size={18} />, label: "User Management", value: "Control student & counselor accounts" },
  { icon: <BarChart3 size={18} />, label: "Analytics", value: "Institution-wide reporting and insights" },
  { icon: <ClipboardList size={18} />, label: "Audit Logs", value: "Full event history and compliance trails" },
  { icon: <Settings size={18} />, label: "Configuration", value: "System toggles and feature flags" },
];

export default function AdminLogin() {
  const auth = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState("login"); // login | register
  const [email, setEmail] = useState("admin@nu.edu.pk");
  const [password, setPassword] = useState("password123");
  const [name, setName] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(1); // 1=credentials, 2=confirm (register)

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    setLoading(true);
    try {
      if (mode === "register") {
        const res = await auth.register(name, email, password, "ADMIN");
        setSuccessMsg(res?.message || "Registration successful. Pending Super Admin approval.");
        setMode("login");
      } else {
        await auth.login(email, password);
      }
    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="al-root">
      {/* Grid noise overlay */}
      <div className="al-noise" />

      <div className="al-layout">
        {/* TOP NAV BAR */}
        <div className="al-topbar">
          <button className="al-back" onClick={() => navigate("/login")} type="button">
            <ChevronLeft size={15} /> All Portals
          </button>
          <div className="al-topbar-brand">
            <div className="al-topbar-icon"><UserCog size={16} color="white" /></div>
            NexCareer Admin
          </div>
          <div className="al-topbar-right">
            <div className="al-status-dot" />
            <span>System Online</span>
          </div>
        </div>

        {/* MAIN */}
        <div className="al-main">
          {/* LEFT: Capabilities */}
          <motion.div
            className="al-info"
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="al-info-tag">ADMINISTRATION PANEL</div>
            <h1 className="al-info-title">Enterprise Control<br />at your fingertips.</h1>
            <p className="al-info-sub">
              Manage the entire NexCareer ecosystem. Oversee users, configure modules, review audits, and drive institutional outcomes.
            </p>

            <div className="al-caps">
              {capabilities.map((c, i) => (
                <motion.div
                  key={i}
                  className="al-cap"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15 + i * 0.08 }}
                >
                  <div className="al-cap-num">{String(i + 1).padStart(2, "0")}</div>
                  <div className="al-cap-icon">{c.icon}</div>
                  <div>
                    <div className="al-cap-label">{c.label}</div>
                    <div className="al-cap-val">{c.value}</div>
                  </div>
                </motion.div>
              ))}
            </div>

            {/* Security notice */}
            <div className="al-notice">
              <ShieldCheck size={15} />
              <span>This portal is restricted to authorized administrators only. All access is logged.</span>
            </div>
          </motion.div>

          {/* RIGHT: Auth Form */}
          <motion.div
            className="al-form-zone"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, delay: 0.1 }}
          >
            <div className="al-card">
              {/* Card top */}
              <div className="al-card-top">
                <div className="al-card-badge">
                  <UserCog size={14} /> Admin Access
                </div>
                <div className="al-card-title">
                  {mode === "login" ? "Sign In" : "Register Admin"}
                </div>
              </div>

              {/* Tabs */}
              <div className="al-mode-row">
                <button
                  className={`al-mode-btn ${mode === "login" ? "al-mode-active" : ""}`}
                  onClick={() => { setMode("login"); setError(""); }}
                  type="button"
                >
                  Sign In
                </button>
                <button
                  className={`al-mode-btn ${mode === "register" ? "al-mode-active" : ""}`}
                  onClick={() => { setMode("register"); setError(""); }}
                  type="button"
                >
                  Register
                </button>
              </div>

              <AnimatePresence>
                {error && (
                  <motion.div className="al-error" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    ⚠ {error}
                  </motion.div>
                )}
                {successMsg && (
                  <motion.div
                    className="al-success"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    style={{
                      background: "rgba(34, 197, 94, 0.1)",
                      border: "1px solid rgba(34, 197, 94, 0.3)",
                      color: "#15803d",
                      padding: "10px 14px",
                      borderRadius: "10px",
                      fontSize: "13px",
                      fontWeight: "500",
                      marginBottom: "16px"
                    }}
                  >
                    ✓ {successMsg}
                  </motion.div>
                )}
              </AnimatePresence>

              <form onSubmit={handleSubmit}>
                <AnimatePresence mode="wait">
                  <motion.div
                    key={mode}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                  >
                    {mode === "register" && (
                      <div className="al-field">
                        <label className="al-label">Full Name</label>
                        <div className="al-iw">
                          <User size={15} className="al-ico" />
                          <input
                            className="al-inp"
                            type="text"
                            placeholder="Admin Name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            onFocus={(e) => e.target.select()}
                            required
                            disabled={loading}
                            maxLength={50}
                          />
                        </div>
                      </div>
                    )}

                    <div className="al-field">
                      <label className="al-label">Admin Email</label>
                      <div className="al-iw">
                        <Mail size={15} className="al-ico" />
                        <input
                          className="al-inp"
                          type="email"
                          placeholder="admin@institution.edu.pk"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          onFocus={(e) => e.target.select()}
                          required
                          disabled={loading}
                          maxLength={100}
                        />
                      </div>
                    </div>

                    <div className="al-field">
                      <div className="al-field-row">
                        <label className="al-label">Password</label>
                        {mode === "login" && <button className="al-link" type="button">Reset</button>}
                      </div>
                      <div className="al-iw">
                        <Lock size={15} className="al-ico" />
                        <input
                          className="al-inp"
                          type={showPass ? "text" : "password"}
                          placeholder="••••••••"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          onFocus={(e) => e.target.select()}
                          required
                          disabled={loading}
                          minLength={8}
                          maxLength={64}
                        />
                        <button type="button" className="al-eye" onClick={() => setShowPass(!showPass)} tabIndex={-1}>
                          {showPass ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                    </div>

                    <motion.button
                      className="al-submit"
                      type="submit"
                      disabled={loading}
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.99 }}
                    >
                      {loading ? <span className="al-spin" /> : (
                        <><span>{mode === "login" ? "Access Panel" : "Register Admin"}</span><ArrowRight size={17} /></>
                      )}
                    </motion.button>
                  </motion.div>
                </AnimatePresence>

                {mode === "login" && (
                  <div className="al-demo">
                    <span className="al-demo-lbl">Quick demo:</span>
                    <button
                      type="button"
                      className="al-demo-chip"
                      onClick={() => { setEmail("admin@nu.edu.pk"); setPassword("password123"); }}
                    >
                      admin@nu.edu.pk
                    </button>
                  </div>
                )}
              </form>

              <div className="al-foot">
                <ShieldCheck size={13} />
                All sessions are encrypted and audited
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap');

        .al-root {
          min-height: 100vh;
          font-family: 'Inter', sans-serif;
          background: linear-gradient(160deg, #0f172a 0%, #1e293b 60%, #0f172a 100%);
          position: relative;
          overflow: hidden;
        }
        .al-noise {
          position: absolute; inset: 0;
          background-image:
            radial-gradient(ellipse 700px 400px at 10% 20%, rgba(99,102,241,0.12), transparent 60%),
            radial-gradient(ellipse 500px 400px at 85% 70%, rgba(14,165,233,0.10), transparent 60%);
          background-size: cover;
        }

        /* TOPBAR */
        .al-topbar {
          position: relative; z-index: 10;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 16px 36px;
          border-bottom: 1px solid rgba(255,255,255,0.06);
          background: rgba(15,23,42,0.7);
          backdrop-filter: blur(12px);
        }
        .al-back {
          display: flex;
          align-items: center;
          gap: 6px;
          background: rgba(255,255,255,0.06);
          border: 1px solid rgba(255,255,255,0.1);
          color: rgba(255,255,255,0.65);
          border-radius: 999px;
          padding: 7px 14px;
          font-size: 13px;
          font-weight: 500;
          cursor: pointer;
          transition: all 0.2s;
          font-family: 'Inter', sans-serif;
        }
        .al-back:hover { background: rgba(255,255,255,0.12); color: white; transform: translateX(-2px); }
        .al-topbar-brand {
          display: flex; align-items: center; gap: 10px;
          font-size: 15px; font-weight: 700; color: white;
          letter-spacing: -0.01em;
        }
        .al-topbar-icon {
          width: 30px; height: 30px;
          border-radius: 10px;
          background: linear-gradient(135deg, #6366f1, #4f46e5);
          display: flex; align-items: center; justify-content: center;
        }
        .al-topbar-right {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 12px;
          color: rgba(255,255,255,0.5);
          font-weight: 500;
        }
        .al-status-dot {
          width: 8px; height: 8px;
          border-radius: 50%;
          background: #22c55e;
          box-shadow: 0 0 0 4px rgba(34,197,94,0.15);
          animation: alpulse 2s ease-in-out infinite;
        }
        @keyframes alpulse { 0%,100%{opacity:1} 50%{opacity:0.5} }

        /* MAIN */
        .al-main {
          position: relative; z-index: 1;
          display: grid;
          grid-template-columns: 1.1fr 0.9fr;
          min-height: calc(100vh - 65px);
        }

        /* LEFT INFO */
        .al-info {
          padding: 52px 56px;
          display: flex;
          flex-direction: column;
          gap: 28px;
          color: white;
        }
        .al-info-tag {
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.12em;
          color: rgba(99,102,241,0.9);
          text-transform: uppercase;
        }
        .al-info-title {
          font-size: 46px;
          font-weight: 800;
          line-height: 1.1;
          letter-spacing: -0.03em;
          margin: 0;
        }
        .al-info-sub {
          font-size: 16px;
          color: rgba(255,255,255,0.6);
          line-height: 1.65;
          max-width: 50ch;
          margin: 0;
        }
        .al-caps { display: flex; flex-direction: column; gap: 2px; }
        .al-cap {
          display: flex;
          align-items: center;
          gap: 14px;
          padding: 14px 16px;
          border-radius: 14px;
          border: 1px solid rgba(255,255,255,0.06);
          background: rgba(255,255,255,0.03);
          transition: all 0.2s;
        }
        .al-cap:hover {
          background: rgba(255,255,255,0.06);
          border-color: rgba(99,102,241,0.25);
        }
        .al-cap-num {
          font-size: 11px;
          font-weight: 700;
          color: rgba(99,102,241,0.7);
          font-variant-numeric: tabular-nums;
          width: 24px;
          flex-shrink: 0;
        }
        .al-cap-icon {
          width: 36px; height: 36px;
          border-radius: 10px;
          background: rgba(99,102,241,0.12);
          color: #818cf8;
          display: flex; align-items: center; justify-content: center;
          flex-shrink: 0;
        }
        .al-cap-label { font-weight: 600; font-size: 14px; }
        .al-cap-val { font-size: 12px; color: rgba(255,255,255,0.5); margin-top: 2px; }
        .al-notice {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 12px;
          color: rgba(255,255,255,0.45);
          background: rgba(99,102,241,0.06);
          border: 1px solid rgba(99,102,241,0.15);
          border-radius: 12px;
          padding: 12px 14px;
        }

        /* RIGHT FORM */
        .al-form-zone {
          background: rgba(255,255,255,0.97);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 40px 36px;
        }
        .al-card { width: min(420px, 100%); }
        .al-card-top {
          margin-bottom: 20px;
        }
        .al-card-badge {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.08em;
          color: #4f46e5;
          background: rgba(99,102,241,0.08);
          border: 1px solid rgba(99,102,241,0.2);
          border-radius: 999px;
          padding: 5px 10px;
          margin-bottom: 12px;
        }
        .al-card-title {
          font-size: 28px;
          font-weight: 800;
          color: #0f172a;
          letter-spacing: -0.02em;
        }
        .al-mode-row {
          display: flex;
          background: rgba(15,23,42,0.06);
          border-radius: 12px;
          padding: 4px;
          gap: 4px;
          margin-bottom: 20px;
        }
        .al-mode-btn {
          flex: 1;
          padding: 9px;
          border: none;
          background: transparent;
          border-radius: 8px;
          font-size: 13px;
          font-weight: 600;
          color: rgba(15,23,42,0.45);
          cursor: pointer;
          transition: all 0.2s;
          font-family: 'Inter', sans-serif;
        }
        .al-mode-active {
          background: white;
          color: #4f46e5;
          box-shadow: 0 2px 10px rgba(0,0,0,0.1);
        }
        .al-error {
          background: rgba(239,68,68,0.08);
          border: 1px solid rgba(239,68,68,0.2);
          color: #dc2626;
          padding: 10px 14px;
          border-radius: 10px;
          font-size: 13px;
          font-weight: 500;
          margin-bottom: 16px;
        }
        .al-field { margin-bottom: 16px; }
        .al-field-row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
        .al-label {
          display: block;
          font-size: 11px;
          font-weight: 700;
          color: rgba(15,23,42,0.55);
          text-transform: uppercase;
          letter-spacing: 0.05em;
          margin-bottom: 6px;
        }
        .al-iw {
          display: flex;
          align-items: center;
          gap: 10px;
          border: 1.5px solid rgba(15,23,42,0.12);
          background: #f8fafc;
          border-radius: 12px;
          padding: 12px 14px;
          transition: all 0.2s;
        }
        .al-iw:focus-within {
          border-color: #6366f1;
          background: white;
          box-shadow: 0 0 0 4px rgba(99,102,241,0.1);
        }
        .al-ico { color: rgba(15,23,42,0.35); flex-shrink: 0; }
        .al-inp { flex: 1; border: none; outline: none; background: transparent; font-size: 14px; font-family: 'Inter', sans-serif; color: #0f172a; }
        .al-link { font-size: 12px; font-weight: 600; color: #4f46e5; border: none; background: none; cursor: pointer; font-family: 'Inter', sans-serif; }
        .al-link:hover { text-decoration: underline; }
        .al-eye { color: rgba(15,23,42,0.35); border: none; background: none; cursor: pointer; display: flex; padding: 0; }
        .al-submit {
          width: 100%;
          padding: 14px;
          border: none;
          border-radius: 14px;
          background: linear-gradient(135deg, #6366f1, #4f46e5);
          color: white;
          font-size: 15px;
          font-weight: 700;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          margin-top: 8px;
          box-shadow: 0 8px 28px rgba(99,102,241,0.35);
          transition: all 0.2s;
          font-family: 'Inter', sans-serif;
        }
        .al-submit:disabled { opacity: 0.65; cursor: not-allowed; }
        .al-spin {
          width: 18px; height: 18px;
          border: 2px solid rgba(255,255,255,0.3);
          border-top-color: white;
          border-radius: 50%;
          animation: spin 0.7s linear infinite;
        }
        @keyframes spin { to { transform: rotate(360deg); } }
        .al-demo {
          display: flex; align-items: center; gap: 10px;
          margin-top: 14px; padding-top: 14px;
          border-top: 1px solid rgba(15,23,42,0.08);
        }
        .al-demo-lbl { font-size: 12px; color: rgba(15,23,42,0.4); }
        .al-demo-chip {
          font-size: 12px; font-weight: 600; color: #4f46e5;
          border: 1px solid rgba(99,102,241,0.2);
          background: rgba(99,102,241,0.06);
          border-radius: 999px; padding: 4px 10px;
          cursor: pointer; font-family: 'Inter', sans-serif; transition: all 0.2s;
        }
        .al-demo-chip:hover { background: rgba(99,102,241,0.12); }
        .al-foot {
          display: flex; align-items: center; justify-content: center; gap: 6px;
          margin-top: 22px;
          font-size: 12px;
          color: rgba(15,23,42,0.4);
        }

        @media (max-width: 900px) {
          .al-main { grid-template-columns: 1fr; }
          .al-info { display: none; }
          .al-form-zone { min-height: calc(100vh - 65px); }
        }
      `}</style>
    </div>
  );
}
