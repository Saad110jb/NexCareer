import React, { useMemo, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import Sidebar from "../components/layout/Sidebar";
import Topbar from "../components/layout/Topbar";
import ChatWidget from "../components/chat/ChatWidget";

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const location = useLocation();

  const title = useMemo(() => {
    if (location.pathname.startsWith("/electives")) return "Elective Recommendation Engine";
    if (location.pathname.startsWith("/assessment-lab")) return "Skill Assessment Lab";
    return "Career GPS Dashboard";
  }, [location.pathname]);

  return (
    <div className="appShell">
      <Sidebar open={sidebarOpen} onToggle={() => setSidebarOpen((v) => !v)} />

      <div className="appMain">
        <Topbar title={title} onMenu={() => setSidebarOpen((v) => !v)} />

        <motion.main
          className="appContent"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
        >
          <Outlet />
        </motion.main>

        <ChatWidget />
      </div>
    </div>
  );
}