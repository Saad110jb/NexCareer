import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  GraduationCap, UserRoundCheck, UserCog, ShieldCheck,
  ArrowRight, Sparkles, Globe,
} from "lucide-react";

const portals = [
  {
    key: "student",
    path: "/login/student",
    icon: <GraduationCap size={26} />,
    label: "Student",
    sub: "Academic pathways & career GPS",
    description: "Access your personalized career guidance, smart elective recommendations, and skill assessment lab.",
    color: "#2563eb",
    gradient: "linear-gradient(135deg, #1e40af, #2563eb, #3b82f6)",
    glow: "rgba(37,99,235,0.45)",
    bg: "rgba(37,99,235,0.06)",
    border: "rgba(37,99,235,0.18)",
    tag: "Most Popular",
    tagColor: "#2563eb",
  },
  {
    key: "counselor",
    path: "/login/counselor",
    icon: <UserRoundCheck size={26} />,
    label: "Counselor",
    sub: "Student monitoring & analytics",
    description: "Monitor student journeys, manage advisory sessions, and access cohort-level performance analytics.",
    color: "#059669",
    gradient: "linear-gradient(135deg, #065f46, #059669, #10b981)",
    glow: "rgba(5,150,105,0.4)",
    bg: "rgba(5,150,105,0.06)",
    border: "rgba(5,150,105,0.18)",
    tag: "Academic Staff",
    tagColor: "#059669",
  },
  {
    key: "admin",
    path: "/login/admin",
    icon: <UserCog size={26} />,
    label: "Admin",
    sub: "Institution management & config",
    description: "Manage users, configure system settings, review audit logs, and control all institutional modules.",
    color: "#4f46e5",
    gradient: "linear-gradient(135deg, #312e81, #4f46e5, #6366f1)",
    glow: "rgba(79,70,229,0.4)",
    bg: "rgba(79,70,229,0.06)",
    border: "rgba(79,70,229,0.18)",
    tag: "Management",
    tagColor: "#4f46e5",
  },
  {
    key: "super-admin",
    path: "/login/super-admin",
    icon: <ShieldCheck size={26} />,
    label: "Super Admin",
    sub: "Full system control & governance",
    description: "Highest privilege access for system governance, security key rotation, and cross-institution oversight.",
    color: "#7c3aed",
    gradient: "linear-gradient(135deg, #4c1d95, #7c3aed, #a855f7)",
    glow: "rgba(124,58,237,0.4)",
    bg: "rgba(124,58,237,0.06)",
    border: "rgba(124,58,237,0.18)",
    tag: "Restricted",
    tagColor: "#a855f7",
    restricted: true,
  },
];

export default function PortalSelector() {
  const navigate = useNavigate();
  const [hovered, setHovered] = useState(null);
  const [selected, setSelected] = useState(null);

  const handleSelect = (portal) => {
    setSelected(portal.key);
    setTimeout(() => navigate(portal.path), 320);
  };

  return (
    <div className="ps-root">
      {/* Animated background */}
      <div className="ps-bg" />
      <div className="ps-orb ps-orb-1" />
      <div className="ps-orb ps-orb-2" />
      <div className="ps-orb ps-orb-3" />
      <div className="ps-grid-pattern" />

      <div className="ps-shell">
        {/* HEADER */}
        <motion.header
          className="ps-header"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <div className="ps-logo">
            <div className="ps-logo-mark">N</div>
            <div>
              <div className="ps-logo-name">NexCareer</div>
              <div className="ps-logo-sub">Academic Excellence Platform</div>
            </div>
          </div>
          <div className="ps-header-right">
            <div className="ps-live-indicator">
              <div className="ps-live-dot" />
              <span>All systems operational</span>
            </div>
          </div>
        </motion.header>

        {/* HERO */}
        <motion.div
          className="ps-hero"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
        >
          <div className="ps-hero-badge">
            <Sparkles size={14} />
            <span>NexCareer 2.0 — AI-Powered Academic Suite</span>
          </div>
          <h1 className="ps-hero-title">
            Choose your<br />
            <span className="ps-hero-gradient">access portal.</span>
          </h1>
          <p className="ps-hero-sub">
            Role-based access ensures a tailored experience for every stakeholder in the NexCareer ecosystem.
          </p>
        </motion.div>

        {/* PORTALS GRID */}
        <div className="ps-portals">
          {portals.map((portal, i) => (
            <motion.button
              key={portal.key}
              className={`ps-portal-card ${hovered === portal.key ? "ps-portal-hovered" : ""} ${selected === portal.key ? "ps-portal-selected" : ""}`}
              style={{
                "--portal-color": portal.color,
                "--portal-bg": portal.bg,
                "--portal-border": portal.border,
                "--portal-glow": portal.glow,
              }}
              onClick={() => handleSelect(portal)}
              onMouseEnter={() => setHovered(portal.key)}
              onMouseLeave={() => setHovered(null)}
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.15 + i * 0.08, ease: "easeOut" }}
              whileHover={{ y: -6, scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
              type="button"
            >
              {/* Card glow effect */}
              <div className="ps-card-glow" />

              {/* Top row */}
              <div className="ps-card-top">
                <div className="ps-card-icon" style={{ background: portal.gradient }}>
                  {portal.icon}
                </div>
                <span
                  className="ps-card-tag"
                  style={{ color: portal.tagColor, borderColor: `${portal.tagColor}30`, background: `${portal.tagColor}10` }}
                >
                  {portal.tag}
                </span>
              </div>

              {/* Labels */}
              <div className="ps-card-label">{portal.label}</div>
              <div className="ps-card-sub">{portal.sub}</div>

              {/* Description */}
              <p className="ps-card-desc">{portal.description}</p>

              {/* CTA */}
              <div className="ps-card-cta" style={{ color: portal.color }}>
                <span>Enter Portal</span>
                <motion.span
                  animate={{ x: hovered === portal.key ? 4 : 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <ArrowRight size={16} />
                </motion.span>
              </div>

              {/* Bottom divider */}
              <div className="ps-card-divider" style={{ background: `linear-gradient(90deg, transparent, ${portal.color}40, transparent)` }} />

              {/* Restricted badge overlay */}
              {portal.restricted && (
                <div className="ps-restricted-badge">
                  <ShieldCheck size={10} />
                  Secure
                </div>
              )}
            </motion.button>
          ))}
        </div>

        {/* FOOTER */}
        <motion.footer
          className="ps-footer"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
        >
          <div className="ps-footer-left">
            <Globe size={13} />
            <span>NexCareer Platform · NU FAST Campus</span>
          </div>
          <div className="ps-footer-center">
            Secure by design · Role-based access · Audit-friendly
          </div>
          <div className="ps-footer-right">
            v2.0.0
          </div>
        </motion.footer>
      </div>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap');

        .ps-root {
          min-height: 100vh;
          font-family: 'Inter', sans-serif;
          position: relative;
          overflow: hidden;
          background: #060b18;
        }
        .ps-bg {
          position: absolute; inset: 0;
          background: linear-gradient(160deg, #060b18 0%, #0b1227 50%, #060b18 100%);
        }
        .ps-grid-pattern {
          position: absolute; inset: 0;
          background-image:
            linear-gradient(rgba(255,255,255,0.02) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,0.02) 1px, transparent 1px);
          background-size: 48px 48px;
          pointer-events: none;
        }
        .ps-orb { position: absolute; border-radius: 50%; filter: blur(90px); pointer-events: none; }
        .ps-orb-1 {
          width: 700px; height: 700px; top: -200px; left: -150px;
          background: radial-gradient(circle, rgba(37,99,235,0.2) 0%, transparent 70%);
          animation: psFloat 12s ease-in-out infinite;
        }
        .ps-orb-2 {
          width: 600px; height: 600px; bottom: -150px; right: -100px;
          background: radial-gradient(circle, rgba(124,58,237,0.18) 0%, transparent 70%);
          animation: psFloat 15s ease-in-out infinite reverse;
        }
        .ps-orb-3 {
          width: 450px; height: 450px; top: 40%; left: 40%;
          background: radial-gradient(circle, rgba(5,150,105,0.1) 0%, transparent 70%);
          animation: psFloat 10s ease-in-out infinite;
          animation-delay: -5s;
        }
        @keyframes psFloat { 0%,100%{transform:translate(0,0)} 33%{transform:translate(20px,-15px)} 66%{transform:translate(-15px,20px)} }

        .ps-shell {
          position: relative; z-index: 1;
          min-height: 100vh;
          display: flex;
          flex-direction: column;
          padding: 0 24px 32px;
          max-width: 1300px;
          margin: 0 auto;
        }

        /* HEADER */
        .ps-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 24px 0 20px;
          border-bottom: 1px solid rgba(255,255,255,0.06);
          margin-bottom: 0;
        }
        .ps-logo { display: flex; align-items: center; gap: 12px; }
        .ps-logo-mark {
          width: 44px; height: 44px;
          border-radius: 16px;
          background: linear-gradient(135deg, #1e40af, #2563eb);
          display: flex; align-items: center; justify-content: center;
          font-size: 22px; font-weight: 900; color: white;
          box-shadow: 0 8px 24px rgba(37,99,235,0.35);
        }
        .ps-logo-name { font-size: 18px; font-weight: 800; color: white; letter-spacing: -0.02em; }
        .ps-logo-sub { font-size: 11px; color: rgba(255,255,255,0.4); margin-top: 2px; }
        .ps-live-indicator {
          display: flex; align-items: center; gap: 8px;
          font-size: 12px; color: rgba(255,255,255,0.45); font-weight: 500;
        }
        .ps-live-dot {
          width: 8px; height: 8px; border-radius: 50%;
          background: #22c55e;
          box-shadow: 0 0 0 4px rgba(34,197,94,0.15);
          animation: psDotPulse 2s ease-in-out infinite;
        }
        @keyframes psDotPulse { 0%,100%{opacity:1} 50%{opacity:0.4} }

        /* HERO */
        .ps-hero {
          text-align: center;
          padding: 56px 0 48px;
          color: white;
        }
        .ps-hero-badge {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          font-size: 12px;
          font-weight: 600;
          color: rgba(255,255,255,0.6);
          background: rgba(255,255,255,0.06);
          border: 1px solid rgba(255,255,255,0.1);
          border-radius: 999px;
          padding: 6px 14px;
          margin-bottom: 24px;
          letter-spacing: 0.02em;
        }
        .ps-hero-title {
          font-size: 64px;
          font-weight: 900;
          line-height: 1.0;
          letter-spacing: -0.04em;
          margin: 0 0 16px;
        }
        .ps-hero-gradient {
          background: linear-gradient(90deg, #60a5fa, #a78bfa, #34d399);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }
        .ps-hero-sub {
          font-size: 18px;
          color: rgba(255,255,255,0.5);
          max-width: 55ch;
          margin: 0 auto;
          line-height: 1.6;
          font-weight: 400;
        }

        /* PORTALS GRID */
        .ps-portals {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 16px;
          margin-bottom: 40px;
        }
        .ps-portal-card {
          position: relative;
          text-align: left;
          border: 1px solid var(--portal-border);
          background: rgba(255,255,255,0.03);
          border-radius: 22px;
          padding: 24px 22px;
          cursor: pointer;
          transition: all 0.3s;
          overflow: hidden;
          backdrop-filter: blur(12px);
          display: flex;
          flex-direction: column;
          gap: 0;
        }
        .ps-portal-card:focus-visible { outline: 2px solid var(--portal-color); outline-offset: 3px; }
        .ps-portal-hovered {
          border-color: var(--portal-color);
          background: var(--portal-bg);
          box-shadow: 0 0 40px var(--portal-glow), 0 20px 60px rgba(0,0,0,0.4);
        }
        .ps-portal-selected {
          transform: scale(0.98) !important;
          opacity: 0.7;
        }
        .ps-card-glow {
          position: absolute;
          top: 0; left: 0; right: 0;
          height: 1px;
          background: linear-gradient(90deg, transparent, var(--portal-color), transparent);
          opacity: 0;
          transition: opacity 0.3s;
        }
        .ps-portal-hovered .ps-card-glow { opacity: 1; }
        .ps-card-top {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          margin-bottom: 18px;
        }
        .ps-card-icon {
          width: 54px; height: 54px;
          border-radius: 16px;
          display: flex; align-items: center; justify-content: center;
          color: white;
          box-shadow: 0 8px 24px var(--portal-glow);
        }
        .ps-card-tag {
          font-size: 11px;
          font-weight: 600;
          border-radius: 999px;
          padding: 4px 10px;
          border: 1px solid;
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }
        .ps-card-label {
          font-size: 22px;
          font-weight: 800;
          color: white;
          letter-spacing: -0.02em;
          margin-bottom: 4px;
        }
        .ps-card-sub {
          font-size: 13px;
          color: rgba(255,255,255,0.5);
          font-weight: 500;
          margin-bottom: 14px;
        }
        .ps-card-desc {
          font-size: 13px;
          color: rgba(255,255,255,0.4);
          line-height: 1.55;
          flex: 1;
          margin: 0 0 18px;
        }
        .ps-portal-hovered .ps-card-desc { color: rgba(255,255,255,0.6); }
        .ps-card-cta {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 13px;
          font-weight: 700;
          margin-bottom: 16px;
        }
        .ps-card-divider {
          height: 1px;
          width: 100%;
          margin-bottom: 0;
        }
        .ps-restricted-badge {
          position: absolute;
          top: 14px;
          right: 14px;
          display: flex;
          align-items: center;
          gap: 4px;
          font-size: 10px;
          font-weight: 700;
          color: #a855f7;
          background: rgba(168,85,247,0.1);
          border: 1px solid rgba(168,85,247,0.25);
          border-radius: 999px;
          padding: 3px 8px;
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }

        /* FOOTER */
        .ps-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding-top: 20px;
          border-top: 1px solid rgba(255,255,255,0.06);
          font-size: 12px;
          color: rgba(255,255,255,0.3);
        }
        .ps-footer-left, .ps-footer-right { display: flex; align-items: center; gap: 6px; }
        .ps-footer-center { font-weight: 500; }

        @media (max-width: 1100px) {
          .ps-portals { grid-template-columns: repeat(2, 1fr); }
        }
        @media (max-width: 650px) {
          .ps-portals { grid-template-columns: 1fr; }
          .ps-hero-title { font-size: 42px; }
        }
      `}</style>
    </div>
  );
}
