import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  UserRoundCheck, Mail, Lock, User, ArrowRight, ChevronLeft,
  HeartHandshake, LineChart, Users, Shield, Eye, EyeOff, Briefcase,
} from "lucide-react";
import { useAuth } from "../App";

const pillars = [
  { icon: <HeartHandshake size={20} />, title: "Student Monitoring", desc: "Real-time oversight of academic journeys and milestone progress" },
  { icon: <LineChart size={20} />, title: "Analytics Dashboard", desc: "Comprehensive performance metrics and cohort-level insights" },
  { icon: <Users size={20} />, title: "Career Guidance", desc: "Personalized session management and outcome tracking" },
  { icon: <Shield size={20} />, title: "Secure Access", desc: "Role-verified login with audit-trail accountability" },
];

export default function CounselorLogin() {
  const auth = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("advisor@nu.edu.pk");
  const [password, setPassword] = useState("password123");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [hovered, setHovered] = useState(null);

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
    <div className="cl-root">
      <div className="cl-bg-mesh" />
      <div className="cl-orb cl-orb-a" />
      <div className="cl-orb cl-orb-b" />

      <div className="cl-layout">
        {/* LEFT PANEL */}
        <motion.div
          className="cl-panel"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <button className="cl-back" onClick={() => navigate("/login")} type="button">
            <ChevronLeft size={15} /> All Portals
          </button>

          <div className="cl-badge">
            <div className="cl-badge-icon"><Briefcase size={16} color="white" /></div>
            Counselor Portal
          </div>

          <h1 className="cl-headline">
            Guide students to <span className="cl-em">better futures.</span>
          </h1>
          <p className="cl-tagline">
            Comprehensive tooling for academic advisors — monitor, analyze, and actively shape student success.
          </p>

          {/* Pillar cards */}
          <div className="cl-pillars">
            {pillars.map((p, i) => (
              <motion.div
                key={i}
                className={`cl-pillar ${hovered === i ? "cl-pillar-hovered" : ""}`}
                onMouseEnter={() => setHovered(i)}
                onMouseLeave={() => setHovered(null)}
                whileHover={{ x: 4 }}
                transition={{ duration: 0.2 }}
              >
                <div className="cl-pillar-icon">{p.icon}</div>
                <div className="cl-pillar-body">
                  <div className="cl-pillar-title">{p.title}</div>
                  <div className="cl-pillar-desc">{p.desc}</div>
                </div>
                <motion.div
                  className="cl-pillar-arrow"
                  animate={{ opacity: hovered === i ? 1 : 0, x: hovered === i ? 0 : -6 }}
                >
                  <ArrowRight size={16} />
                </motion.div>
              </motion.div>
            ))}
          </div>

          {/* Quote */}
          <div className="cl-quote">
            <div className="cl-quote-mark">"</div>
            <div className="cl-quote-text">The best counselors don't just advise — they illuminate the path.</div>
          </div>
        </motion.div>

        {/* RIGHT PANEL — Form */}
        <motion.div
          className="cl-form-panel"
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.55, delay: 0.1 }}
        >
          <div className="cl-form-card">
            {/* Logo ring */}
            <div className="cl-logo-ring">
              <div className="cl-logo-inner">
                <UserRoundCheck size={26} color="white" />
              </div>
            </div>

            <div className="cl-form-title">Counselor Sign In</div>
            <div className="cl-form-sub">Access your advisory dashboard</div>

            <AnimatePresence>
              {error && (
                <motion.div className="cl-error" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  ⚠ {error}
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={handleSubmit} className="cl-form">
              <div className="cl-field">
                <label className="cl-label">Email Address</label>
                <div className="cl-input-group">
                  <Mail size={16} className="cl-ico" />
                  <input
                    className="cl-inp"
                    type="email"
                    placeholder="advisor@nu.edu.pk"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    required
                    disabled={loading}
                    maxLength={100}
                  />
                </div>
              </div>

              <div className="cl-field">
                <div className="cl-field-hdr">
                  <label className="cl-label">Password</label>
                  <button className="cl-link" type="button">Forgot?</button>
                </div>
                <div className="cl-input-group">
                  <Lock size={16} className="cl-ico" />
                  <input
                    className="cl-inp"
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
                  <button type="button" className="cl-eye" onClick={() => setShowPass(!showPass)} tabIndex={-1}>
                    {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <motion.button
                className="cl-btn"
                type="submit"
                disabled={loading}
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
              >
                {loading ? <span className="cl-spin" /> : (
                  <><span>Access Dashboard</span><ArrowRight size={17} /></>
                )}
              </motion.button>

              <div className="cl-demo-row">
                <span className="cl-demo-txt">Demo login:</span>
                <button
                  type="button"
                  className="cl-demo-chip"
                  onClick={() => { setEmail("advisor@nu.edu.pk"); setPassword("password123"); }}
                >
                  advisor@nu.edu.pk
                </button>
              </div>
            </form>

            <div className="cl-form-foot">
              <div className="cl-trust">
                <div className="cl-trust-dot" />
                Counselor-only access · NexCareer v2
              </div>
              <div className="cl-contact">
                Not yet registered? <button className="cl-link" type="button">Contact admin</button>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap');

        .cl-root {
          min-height: 100vh;
          font-family: 'Inter', sans-serif;
          position: relative;
          overflow: hidden;
          background: #f0fdf4;
        }
        .cl-bg-mesh {
          position: absolute; inset: 0;
          background:
            radial-gradient(ellipse 800px 600px at 20% 10%, rgba(16,185,129,0.18), transparent 70%),
            radial-gradient(ellipse 600px 500px at 80% 80%, rgba(5,150,105,0.12), transparent 70%),
            linear-gradient(160deg, #f0fdf4 0%, #ecfdf5 50%, #f0fdf4 100%);
        }
        .cl-orb { position: absolute; border-radius: 50%; filter: blur(70px); pointer-events: none; }
        .cl-orb-a {
          width: 500px; height: 500px; top: -80px; right: -80px;
          background: radial-gradient(circle, rgba(16,185,129,0.22) 0%, transparent 70%);
          animation: clPulse 8s ease-in-out infinite;
        }
        .cl-orb-b {
          width: 400px; height: 400px; bottom: -60px; left: -60px;
          background: radial-gradient(circle, rgba(5,150,105,0.18) 0%, transparent 70%);
          animation: clPulse 11s ease-in-out infinite reverse;
        }
        @keyframes clPulse { 0%,100%{transform:scale(1)} 50%{transform:scale(1.1)} }

        .cl-layout {
          position: relative; z-index: 1;
          min-height: 100vh;
          display: grid;
          grid-template-columns: 1fr 0.85fr;
        }

        /* LEFT */
        .cl-panel {
          padding: 48px 52px;
          display: flex;
          flex-direction: column;
          gap: 28px;
          color: #064e3b;
        }
        .cl-back {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: rgba(5,150,105,0.1);
          border: 1px solid rgba(5,150,105,0.2);
          color: #065f46;
          border-radius: 999px;
          padding: 7px 14px;
          font-size: 13px;
          font-weight: 500;
          cursor: pointer;
          width: fit-content;
          transition: all 0.2s;
          font-family: 'Inter', sans-serif;
        }
        .cl-back:hover { background: rgba(5,150,105,0.18); transform: translateX(-2px); }
        .cl-badge {
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 13px;
          font-weight: 600;
          color: #065f46;
          text-transform: uppercase;
          letter-spacing: 0.06em;
        }
        .cl-badge-icon {
          width: 32px; height: 32px;
          border-radius: 10px;
          background: linear-gradient(135deg, #10b981, #059669);
          display: flex; align-items: center; justify-content: center;
        }
        .cl-headline {
          font-size: 44px;
          font-weight: 800;
          letter-spacing: -0.03em;
          line-height: 1.1;
          margin: 0;
          color: #022c22;
        }
        .cl-em {
          color: #059669;
          text-decoration: underline wavy rgba(16,185,129,0.5);
          text-underline-offset: 4px;
        }
        .cl-tagline {
          font-size: 16px;
          color: rgba(6,78,59,0.7);
          line-height: 1.6;
          max-width: 48ch;
          margin: 0;
        }
        .cl-pillars { display: flex; flex-direction: column; gap: 8px; }
        .cl-pillar {
          display: flex;
          align-items: center;
          gap: 14px;
          padding: 14px 16px;
          border-radius: 16px;
          border: 1px solid rgba(5,150,105,0.12);
          background: rgba(255,255,255,0.6);
          backdrop-filter: blur(8px);
          cursor: default;
          transition: all 0.25s;
        }
        .cl-pillar-hovered {
          border-color: rgba(5,150,105,0.3);
          background: rgba(255,255,255,0.9);
          box-shadow: 0 4px 20px rgba(5,150,105,0.12);
        }
        .cl-pillar-icon {
          width: 40px; height: 40px;
          border-radius: 12px;
          background: rgba(16,185,129,0.12);
          color: #059669;
          display: flex; align-items: center; justify-content: center;
          flex-shrink: 0;
        }
        .cl-pillar-body { flex: 1; }
        .cl-pillar-title { font-weight: 600; font-size: 14px; color: #022c22; }
        .cl-pillar-desc { font-size: 12px; color: rgba(6,78,59,0.65); margin-top: 3px; }
        .cl-pillar-arrow { color: #059669; }
        .cl-quote {
          display: flex;
          gap: 12px;
          padding: 16px;
          border-radius: 16px;
          background: rgba(16,185,129,0.06);
          border-left: 3px solid #10b981;
        }
        .cl-quote-mark { font-size: 36px; color: #10b981; line-height: 1; font-family: Georgia, serif; }
        .cl-quote-text { font-size: 14px; color: #065f46; font-style: italic; line-height: 1.5; }

        /* RIGHT */
        .cl-form-panel {
          background: white;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 48px 40px;
          border-left: 1px solid rgba(5,150,105,0.1);
          box-shadow: -20px 0 60px rgba(5,150,105,0.06);
        }
        .cl-form-card { width: min(420px, 100%); }
        .cl-logo-ring {
          width: 72px; height: 72px;
          border-radius: 50%;
          background: conic-gradient(#10b981, #059669, #34d399, #10b981);
          display: flex; align-items: center; justify-content: center;
          margin: 0 auto 20px;
          padding: 3px;
        }
        .cl-logo-inner {
          width: 100%; height: 100%;
          border-radius: 50%;
          background: linear-gradient(135deg, #059669, #10b981);
          display: flex; align-items: center; justify-content: center;
        }
        .cl-form-title {
          font-size: 24px;
          font-weight: 800;
          color: #022c22;
          text-align: center;
          letter-spacing: -0.02em;
        }
        .cl-form-sub {
          text-align: center;
          color: rgba(6,78,59,0.6);
          font-size: 14px;
          margin-top: 6px;
          margin-bottom: 24px;
        }
        .cl-error {
          background: rgba(239,68,68,0.08);
          border: 1px solid rgba(239,68,68,0.2);
          color: #dc2626;
          padding: 10px 14px;
          border-radius: 10px;
          font-size: 13px;
          font-weight: 500;
          margin-bottom: 16px;
        }
        .cl-form { display: flex; flex-direction: column; gap: 0; }
        .cl-field { margin-bottom: 16px; }
        .cl-field-hdr { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
        .cl-label {
          display: block;
          font-size: 11px;
          font-weight: 700;
          color: rgba(6,78,59,0.65);
          text-transform: uppercase;
          letter-spacing: 0.05em;
          margin-bottom: 6px;
        }
        .cl-input-group {
          display: flex;
          align-items: center;
          gap: 10px;
          border: 1.5px solid rgba(5,150,105,0.2);
          background: #f0fdf4;
          border-radius: 12px;
          padding: 12px 14px;
          transition: all 0.2s;
        }
        .cl-input-group:focus-within {
          border-color: #10b981;
          background: white;
          box-shadow: 0 0 0 4px rgba(16,185,129,0.1);
        }
        .cl-ico { color: rgba(5,150,105,0.5); flex-shrink: 0; }
        .cl-inp {
          flex: 1; border: none; outline: none; background: transparent;
          font-size: 14px; font-family: 'Inter', sans-serif; color: #022c22;
        }
        .cl-link {
          font-size: 12px; font-weight: 600; color: #059669;
          border: none; background: none; cursor: pointer; font-family: 'Inter', sans-serif;
        }
        .cl-link:hover { text-decoration: underline; }
        .cl-eye { color: rgba(5,150,105,0.5); border: none; background: none; cursor: pointer; display: flex; padding: 0; }
        .cl-btn {
          width: 100%;
          padding: 14px;
          border: none;
          border-radius: 14px;
          background: linear-gradient(135deg, #10b981, #059669);
          color: white;
          font-size: 15px;
          font-weight: 700;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          margin-top: 8px;
          box-shadow: 0 8px 28px rgba(16,185,129,0.35);
          transition: all 0.2s;
          font-family: 'Inter', sans-serif;
        }
        .cl-btn:disabled { opacity: 0.65; cursor: not-allowed; }
        .cl-spin {
          width: 18px; height: 18px;
          border: 2px solid rgba(255,255,255,0.3);
          border-top-color: white;
          border-radius: 50%;
          animation: spin 0.7s linear infinite;
        }
        @keyframes spin { to { transform: rotate(360deg); } }
        .cl-demo-row {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-top: 14px;
          padding-top: 14px;
          border-top: 1px solid rgba(5,150,105,0.1);
        }
        .cl-demo-txt { font-size: 12px; color: rgba(6,78,59,0.5); }
        .cl-demo-chip {
          font-size: 12px; font-weight: 600; color: #059669;
          border: 1px solid rgba(16,185,129,0.25);
          background: rgba(16,185,129,0.08);
          border-radius: 999px;
          padding: 4px 10px;
          cursor: pointer;
          font-family: 'Inter', sans-serif;
          transition: all 0.2s;
        }
        .cl-demo-chip:hover { background: rgba(16,185,129,0.14); }
        .cl-form-foot { margin-top: 24px; text-align: center; display: flex; flex-direction: column; gap: 8px; }
        .cl-trust {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          font-size: 12px;
          color: rgba(6,78,59,0.5);
          justify-content: center;
        }
        .cl-trust-dot {
          width: 8px; height: 8px; border-radius: 50%;
          background: #10b981;
          box-shadow: 0 0 0 4px rgba(16,185,129,0.15);
        }
        .cl-contact { font-size: 13px; color: rgba(6,78,59,0.6); }

        @media (max-width: 900px) {
          .cl-layout { grid-template-columns: 1fr; }
          .cl-panel { display: none; }
          .cl-form-panel { min-height: 100vh; border-left: none; }
        }
      `}</style>
    </div>
  );
}
