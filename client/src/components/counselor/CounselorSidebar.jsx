import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Users, BookOpen, CalendarDays, Settings, LogOut, PanelLeft } from "lucide-react";
import clsx from "clsx";

const nav = [
  { to: "/counselor/monitoring", label: "Student Monitoring", icon: <Users size={18} /> },
  { to: "/counselor/logs", label: "Mentorship Logs", icon: <BookOpen size={18} /> },
  { to: "/counselor/scheduling", label: "Scheduling", icon: <CalendarDays size={18} /> },
];

export default function CounselorSidebar({ open, onToggle }) {
  const navigate = useNavigate();

  return (
    <motion.aside
      className={clsx("cSidebar", open ? "cSidebar-open" : "cSidebar-collapsed")}
      initial={false}
      animate={{ width: open ? 300 : 96 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
    >
      <div className="cSidebarTop">
        <div className="cBrand">
          <div className="cBrandMark">N</div>
          {open && (
            <div className="cBrandText">
              <div className="cBrandName">NexCareer</div>
              <div className="cBrandSub">Academic Advisor</div>
            </div>
          )}
        </div>

        <button className="iconBtn" onClick={onToggle} aria-label="Toggle sidebar">
          <PanelLeft size={18} />
        </button>
      </div>

      <nav className="cNav">
        {nav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) => clsx("cNavItem", isActive && "cNavItem-active")}
          >
            <span className="cNavIcon">{item.icon}</span>
            {open && <span className="cNavLabel">{item.label}</span>}
          </NavLink>
        ))}
      </nav>

      <div className="cSidebarBottom">
        <button className="cBottomBtn">
          <Settings size={18} />
          {open && <span>Settings</span>}
        </button>

        <button
          className="cBottomBtn"
          onClick={() => navigate("/counselor/login")}
        >
          <LogOut size={18} />
          {open && <span>Logout</span>}
        </button>
      </div>
    </motion.aside>
  );
}