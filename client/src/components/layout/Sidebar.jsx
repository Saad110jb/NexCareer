import React from "react";
import { NavLink } from "react-router-dom";
import { motion } from "framer-motion";
import { LayoutDashboard, User, Layers, FlaskConical, HelpCircle, PanelLeft } from "lucide-react";
import clsx from "clsx";

const nav = [
  { to: "/dashboard", label: "Dashboard", icon: <LayoutDashboard size={18} /> },
  { to: "/profile", label: "Profile", icon: <User size={18} /> }, // placeholder route
  { to: "/electives", label: "Electives", icon: <Layers size={18} /> },
  { to: "/assessment-lab", label: "Assessment Lab", icon: <FlaskConical size={18} /> },
];

export default function Sidebar({ open, onToggle }) {
  return (
    <motion.aside
      className={clsx("sidebar", open ? "sidebar-open" : "sidebar-collapsed")}
      initial={false}
      animate={{ width: open ? 260 : 84 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
    >
      <div className="sidebarTop">
        <div className="brand">
          <div className="brandMark">N</div>
          {open && (
            <div className="brandText">
              <div className="brandName">NEXCAREER</div>
              <div className="brandSub">Academic Excellence</div>
            </div>
          )}
        </div>

        <button className="iconBtn" onClick={onToggle} aria-label="Toggle sidebar">
          <PanelLeft size={18} />
        </button>
      </div>

      <nav className="sidebarNav">
        {nav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) => clsx("navItem", isActive && "navItem-active")}
          >
            <span className="navIcon">{item.icon}</span>
            {open && <span className="navLabel">{item.label}</span>}
            {open && <span className="navGlow" />}
          </NavLink>
        ))}
      </nav>

      <div className="sidebarBottom">
        <button className="helpBtn">
          <HelpCircle size={18} />
          {open && <span>Help Center</span>}
        </button>
      </div>
    </motion.aside>
  );
}