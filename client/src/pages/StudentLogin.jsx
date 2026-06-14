import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  GraduationCap, Mail, Lock, User, ArrowRight, ChevronLeft,
  BookOpen, Lightbulb, Trophy, Star, Eye, EyeOff,
} from "lucide-react";
import { useAuth } from "../App";

const features = [
  { icon: <GraduationCap size={20} />, title: "Career GPS", desc: "AI-matched career pathways based on your academic profile" },
  { icon: <BookOpen size={20} />, title: "Smart Electives", desc: "Data-driven elective recommendations with conflict prevention" },
  { icon: <Lightbulb size={20} />, title: "Skill Lab", desc: "Live coding assessments and competency radar" },
  { icon: <Trophy size={20} />, title: "Progress Tracker", desc: "Real-time GPA analytics and milestone achievements" },
];

export default function StudentLogin() {
  const auth = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState("login"); // login | register
  const [email, setEmail] = useState("saad@cfd.nu.edu.pk");
  const [password, setPassword] = useState("password123");
  const [name, setName] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeFeature, setActiveFeature] = useState(0);

  React.useEffect(() => {
    const interval = setInterval(() => {
      setActiveFeature((prev) => (prev + 1) % features.length);
    }, 2800);
    return () => clearInterval(interval);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    setLoading(true);
    try {
      if (mode === "register") {
        const res = await auth.register(name, email, password, "STUDENT");
        setSuccessMsg(res?.message || "Registration successful. Pending admin approval.");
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
    <div className="sl-root">
      {/* Animated background orbs */}
      <div className="sl-orb sl-orb-1" />
      <div className="sl-orb sl-orb-2" />
      <div className="sl-orb sl-orb-3" />

      <div className="sl-grid">
        {/* LEFT — Hero panel */}
        <motion.aside
          className="sl-left"
          initial={{ opacity: 0, x: -30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        >
          {/* Portal Back Button */}
          <button className="sl-back" onClick={() => navigate("/login")} type="button">
            <ChevronLeft size={16} />
            All Portals
          </button>

          {/* Brand */}
          <div className="sl-brand">
            <div className="sl-brand-icon">
              <GraduationCap size={24} color="white" />
            </div>
            <div>
              <div className="sl-brand-name">NexCareer</div>
              <div className="sl-brand-role">Student Portal</div>
            </div>
          </div>

          {/* Hero text */}
          <div className="sl-hero">
            <h1 className="sl-hero-title">
              Your academic<br />journey, <span className="sl-gradient-text">reimagined.</span>
            </h1>
            <p className="sl-hero-sub">
              AI-powered career guidance, smart elective planning, and real-time progress tracking — all in one place.
            </p>
          </div>

          {/* Feature cards carousel */}
          <div className="sl-features">
            {features.map((f, i) => (
              <motion.div
                key={i}
                className={`sl-feature-card ${activeFeature === i ? "sl-feature-active" : ""}`}
                onClick={() => setActiveFeature(i)}
                animate={{ opacity: activeFeature === i ? 1 : 0.55, scale: activeFeature === i ? 1 : 0.98 }}
                transition={{ duration: 0.3 }}
              >
                <div className="sl-feature-icon">{f.icon}</div>
                <div>
                  <div className="sl-feature-title">{f.title}</div>
                  <div className="sl-feature-desc">{f.desc}</div>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Stats row */}
          <div className="sl-stats">
            {[["2,400+", "Students"], ["94%", "Placement Rate"], ["150+", "Careers Mapped"]].map(([n, l]) => (
              <div key={l} className="sl-stat">
                <div className="sl-stat-num">{n}</div>
                <div className="sl-stat-label">{l}</div>
              </div>
            ))}
          </div>
        </motion.aside>

        {/* RIGHT — Auth form */}
        <motion.main
          className="sl-right"
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        >
          <div className="sl-card">
            {/* Card Header */}
            <div className="sl-card-header">
              <div className="sl-card-icon">
                <GraduationCap size={28} color="white" />
              </div>
              <div className="sl-card-title">
                {mode === "login" ? "Welcome back" : "Join NexCareer"}
              </div>
              <div className="sl-card-sub">
                {mode === "login"
                  ? "Sign in to your student account"
                  : "Create your student account today"}
              </div>
            </div>

            {/* Mode tabs */}
            <div className="sl-tabs">
              <button
                className={`sl-tab ${mode === "login" ? "sl-tab-active" : ""}`}
                onClick={() => { setMode("login"); setError(""); }}
                type="button"
              >
                Sign In
              </button>
              <button
                className={`sl-tab ${mode === "register" ? "sl-tab-active" : ""}`}
                onClick={() => { setMode("register"); setError(""); }}
                type="button"
              >
                Register
              </button>
            </div>

            {/* Error & Success Messages */}
            <AnimatePresence>
              {error && (
                <motion.div
                  className="sl-error"
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                >
                  ⚠ {error}
                </motion.div>
              )}
              {successMsg && (
                <motion.div
                  className="sl-success"
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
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

            {/* Form */}
            <form onSubmit={handleSubmit} className="sl-form">
              <AnimatePresence mode="wait">
                <motion.div
                  key={mode}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                >
                  {mode === "register" && (
                    <div className="sl-field">
                      <label className="sl-label">Full Name</label>
                      <div className="sl-input-wrap">
                        <User size={16} className="sl-input-icon" />
                        <input
                          className="sl-input"
                          type="text"
                          placeholder="Muhammad Ali"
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

                  <div className="sl-field">
                    <label className="sl-label">Institutional Email</label>
                    <div className="sl-input-wrap">
                      <Mail size={16} className="sl-input-icon" />
                      <input
                        className="sl-input"
                        type="email"
                        placeholder="k21xxxx@nu.edu.pk"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        onFocus={(e) => e.target.select()}
                        required
                        disabled={loading}
                        maxLength={100}
                      />
                    </div>
                  </div>

                  <div className="sl-field">
                    <div className="sl-field-row">
                      <label className="sl-label">Password</label>
                      {mode === "login" && (
                        <button className="sl-forgot" type="button">Forgot password?</button>
                      )}
                    </div>
                    <div className="sl-input-wrap">
                      <Lock size={16} className="sl-input-icon" />
                      <input
                        className="sl-input"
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
                      <button
                        type="button"
                        className="sl-eye"
                        onClick={() => setShowPass(!showPass)}
                        tabIndex={-1}
                      >
                        {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>

                  <motion.button
                    className="sl-submit"
                    type="submit"
                    disabled={loading}
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.99 }}
                  >
                    {loading ? (
                      <span className="sl-spinner" />
                    ) : (
                      <>
                        {mode === "login" ? "Sign In" : "Create Account"}
                        <ArrowRight size={18} />
                      </>
                    )}
                  </motion.button>
                </motion.div>
              </AnimatePresence>

              {/* Quick fill for demo */}
              {mode === "login" && (
                <div className="sl-demo">
                  <span className="sl-demo-label">Demo credentials</span>
                  <button
                    type="button"
                    className="sl-demo-btn"
                    onClick={() => { setEmail("saad@cfd.nu.edu.pk"); setPassword("password123"); }}
                  >
                    <Star size={12} />
                    Use demo account
                  </button>
                </div>
              )}
            </form>

            {/* Footer */}
            <div className="sl-footer">
              <div className="sl-secure">
                <div className="sl-secure-dot" />
                Secured by NexCareer Enterprise Security
              </div>
            </div>
          </div>
        </motion.main>
      </div>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap');

        .sl-root {
          min-height: 100vh;
          font-family: 'Inter', sans-serif;
          position: relative;
          overflow: hidden;
          background: linear-gradient(135deg, #0a1628 0%, #0d1f3c 40%, #071630 100%);
        }
        .sl-orb {
          position: absolute;
          border-radius: 50%;
          filter: blur(80px);
          pointer-events: none;
        }
        .sl-orb-1 {
          width: 600px; height: 600px;
          top: -150px; left: -100px;
          background: radial-gradient(circle, rgba(37,99,235,0.35) 0%, transparent 70%);
          animation: slFloat1 8s ease-in-out infinite;
        }
        .sl-orb-2 {
          width: 500px; height: 500px;
          bottom: -100px; right: -80px;
          background: radial-gradient(circle, rgba(16,185,129,0.25) 0%, transparent 70%);
          animation: slFloat2 10s ease-in-out infinite;
        }
        .sl-orb-3 {
          width: 350px; height: 350px;
          top: 40%; right: 35%;
          background: radial-gradient(circle, rgba(139,92,246,0.15) 0%, transparent 70%);
          animation: slFloat3 12s ease-in-out infinite;
        }
        @keyframes slFloat1 { 0%,100%{transform:translate(0,0)} 50%{transform:translate(30px,-20px)} }
        @keyframes slFloat2 { 0%,100%{transform:translate(0,0)} 50%{transform:translate(-20px,30px)} }
        @keyframes slFloat3 { 0%,100%{transform:translate(0,0)} 50%{transform:translate(15px,-15px)} }

        .sl-grid {
          position: relative; z-index: 1;
          min-height: 100vh;
          display: grid;
          grid-template-columns: 1.1fr 0.9fr;
          gap: 0;
        }

        /* LEFT */
        .sl-left {
          padding: 36px 40px;
          display: flex;
          flex-direction: column;
          gap: 28px;
          color: white;
        }
        .sl-back {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: rgba(255,255,255,0.08);
          border: 1px solid rgba(255,255,255,0.12);
          color: rgba(255,255,255,0.75);
          border-radius: 999px;
          padding: 7px 14px;
          font-size: 13px;
          font-weight: 500;
          cursor: pointer;
          width: fit-content;
          transition: all 0.2s;
          font-family: 'Inter', sans-serif;
        }
        .sl-back:hover {
          background: rgba(255,255,255,0.14);
          color: white;
          transform: translateX(-2px);
        }
        .sl-brand {
          display: flex;
          align-items: center;
          gap: 14px;
        }
        .sl-brand-icon {
          width: 52px; height: 52px;
          border-radius: 18px;
          background: linear-gradient(135deg, #2563eb, #1d4ed8);
          display: flex; align-items: center; justify-content: center;
          box-shadow: 0 8px 32px rgba(37,99,235,0.45);
        }
        .sl-brand-name {
          font-size: 22px;
          font-weight: 800;
          letter-spacing: -0.03em;
        }
        .sl-brand-role {
          font-size: 12px;
          color: rgba(255,255,255,0.55);
          font-weight: 500;
          margin-top: 2px;
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }
        .sl-hero { max-width: 48ch; }
        .sl-hero-title {
          font-size: 46px;
          font-weight: 800;
          line-height: 1.05;
          letter-spacing: -0.035em;
          margin: 0;
        }
        .sl-gradient-text {
          background: linear-gradient(90deg, #60a5fa, #34d399);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }
        .sl-hero-sub {
          margin-top: 14px;
          color: rgba(255,255,255,0.65);
          font-size: 16px;
          line-height: 1.6;
        }
        .sl-features { display: flex; flex-direction: column; gap: 10px; }
        .sl-feature-card {
          display: flex;
          align-items: flex-start;
          gap: 14px;
          padding: 14px 16px;
          border-radius: 16px;
          border: 1px solid rgba(255,255,255,0.08);
          background: rgba(255,255,255,0.04);
          cursor: pointer;
          transition: all 0.25s;
        }
        .sl-feature-active {
          border-color: rgba(37,99,235,0.45);
          background: rgba(37,99,235,0.12);
          box-shadow: 0 0 0 1px rgba(37,99,235,0.2) inset;
        }
        .sl-feature-icon {
          width: 38px; height: 38px;
          border-radius: 12px;
          background: rgba(37,99,235,0.18);
          display: flex; align-items: center; justify-content: center;
          flex-shrink: 0;
          color: #60a5fa;
        }
        .sl-feature-title { font-weight: 600; font-size: 14px; }
        .sl-feature-desc { color: rgba(255,255,255,0.60); font-size: 12px; margin-top: 3px; line-height: 1.4; }
        .sl-stats {
          display: flex;
          gap: 0;
          border-radius: 18px;
          border: 1px solid rgba(255,255,255,0.08);
          overflow: hidden;
          background: rgba(255,255,255,0.04);
        }
        .sl-stat {
          flex: 1;
          padding: 14px;
          text-align: center;
          border-right: 1px solid rgba(255,255,255,0.08);
        }
        .sl-stat:last-child { border-right: none; }
        .sl-stat-num { font-size: 24px; font-weight: 800; color: #60a5fa; }
        .sl-stat-label { font-size: 11px; color: rgba(255,255,255,0.55); margin-top: 4px; font-weight: 500; text-transform: uppercase; letter-spacing: 0.04em; }

        /* RIGHT */
        .sl-right {
          background: #f8faff;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 36px 32px;
        }
        .sl-card {
          width: min(460px, 100%);
        }
        .sl-card-header {
          text-align: center;
          margin-bottom: 24px;
        }
        .sl-card-icon {
          width: 62px; height: 62px;
          border-radius: 20px;
          background: linear-gradient(135deg, #2563eb, #1d4ed8);
          display: flex; align-items: center; justify-content: center;
          margin: 0 auto 14px;
          box-shadow: 0 12px 36px rgba(37,99,235,0.35);
        }
        .sl-card-title {
          font-size: 26px;
          font-weight: 800;
          letter-spacing: -0.02em;
          color: #0a1628;
        }
        .sl-card-sub {
          color: rgba(10,22,40,0.55);
          margin-top: 6px;
          font-size: 14px;
        }
        .sl-tabs {
          display: flex;
          background: rgba(10,22,40,0.06);
          border-radius: 14px;
          padding: 4px;
          gap: 4px;
          margin-bottom: 20px;
        }
        .sl-tab {
          flex: 1;
          padding: 9px;
          border: none;
          background: transparent;
          border-radius: 10px;
          font-size: 14px;
          font-weight: 600;
          color: rgba(10,22,40,0.5);
          cursor: pointer;
          transition: all 0.2s;
          font-family: 'Inter', sans-serif;
        }
        .sl-tab-active {
          background: white;
          color: #1d4ed8;
          box-shadow: 0 2px 12px rgba(0,0,0,0.08);
        }
        .sl-error {
          background: rgba(239,68,68,0.08);
          border: 1px solid rgba(239,68,68,0.2);
          color: #dc2626;
          padding: 10px 14px;
          border-radius: 10px;
          font-size: 13px;
          font-weight: 500;
          margin-bottom: 16px;
        }
        .sl-form { display: flex; flex-direction: column; gap: 0; }
        .sl-field { margin-bottom: 16px; }
        .sl-label {
          display: block;
          font-size: 12px;
          font-weight: 600;
          color: rgba(10,22,40,0.65);
          margin-bottom: 6px;
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }
        .sl-field-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 6px;
        }
        .sl-input-wrap {
          display: flex;
          align-items: center;
          gap: 10px;
          border: 1.5px solid rgba(10,22,40,0.12);
          background: white;
          border-radius: 12px;
          padding: 12px 14px;
          transition: all 0.2s;
        }
        .sl-input-wrap:focus-within {
          border-color: #2563eb;
          box-shadow: 0 0 0 4px rgba(37,99,235,0.1);
        }
        .sl-input-icon { color: rgba(10,22,40,0.4); flex-shrink: 0; }
        .sl-input {
          flex: 1;
          border: none;
          outline: none;
          background: transparent;
          font-size: 14px;
          font-family: 'Inter', sans-serif;
          color: #0a1628;
        }
        .sl-forgot {
          font-size: 12px;
          font-weight: 600;
          color: #2563eb;
          border: none;
          background: none;
          cursor: pointer;
          font-family: 'Inter', sans-serif;
          margin-bottom: 6px;
        }
        .sl-forgot:hover { text-decoration: underline; }
        .sl-eye {
          color: rgba(10,22,40,0.4);
          border: none;
          background: none;
          cursor: pointer;
          display: flex;
          padding: 0;
        }
        .sl-eye:hover { color: rgba(10,22,40,0.7); }
        .sl-submit {
          width: 100%;
          padding: 14px;
          border: none;
          border-radius: 14px;
          background: linear-gradient(135deg, #2563eb, #1d4ed8);
          color: white;
          font-size: 15px;
          font-weight: 700;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          margin-top: 8px;
          box-shadow: 0 8px 28px rgba(37,99,235,0.35);
          transition: all 0.2s;
          font-family: 'Inter', sans-serif;
        }
        .sl-submit:disabled { opacity: 0.65; cursor: not-allowed; }
        .sl-spinner {
          width: 18px; height: 18px;
          border: 2px solid rgba(255,255,255,0.3);
          border-top-color: white;
          border-radius: 50%;
          animation: spin 0.7s linear infinite;
        }
        @keyframes spin { to { transform: rotate(360deg); } }
        .sl-demo {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          margin-top: 14px;
          padding-top: 14px;
          border-top: 1px solid rgba(10,22,40,0.08);
        }
        .sl-demo-label { font-size: 12px; color: rgba(10,22,40,0.45); }
        .sl-demo-btn {
          display: flex;
          align-items: center;
          gap: 5px;
          font-size: 12px;
          font-weight: 600;
          color: #2563eb;
          border: 1px solid rgba(37,99,235,0.2);
          background: rgba(37,99,235,0.06);
          border-radius: 999px;
          padding: 5px 10px;
          cursor: pointer;
          font-family: 'Inter', sans-serif;
          transition: all 0.2s;
        }
        .sl-demo-btn:hover { background: rgba(37,99,235,0.12); }
        .sl-footer { margin-top: 20px; text-align: center; }
        .sl-secure {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          font-size: 12px;
          color: rgba(10,22,40,0.45);
        }
        .sl-secure-dot {
          width: 8px; height: 8px;
          border-radius: 50%;
          background: #22c55e;
          box-shadow: 0 0 0 4px rgba(34,197,94,0.15);
          animation: pulse 2s ease-in-out infinite;
        }
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }

        @media (max-width: 900px) {
          .sl-grid { grid-template-columns: 1fr; }
          .sl-left { display: none; }
          .sl-right { min-height: 100vh; background: linear-gradient(135deg, #0a1628, #0d1f3c); }
          .sl-card { color: white; }
          .sl-card-title { color: white; }
          .sl-card-sub { color: rgba(255,255,255,0.6); }
          .sl-tabs { background: rgba(255,255,255,0.1); }
          .sl-tab { color: rgba(255,255,255,0.5); }
          .sl-tab-active { color: #2563eb; }
          .sl-input-wrap { background: rgba(255,255,255,0.95); }
        }
      `}</style>
    </div>
  );
}
