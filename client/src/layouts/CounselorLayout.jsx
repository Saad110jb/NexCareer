import React, { useMemo, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import Topbar from "../components/layout/Topbar";
import CounselorSidebar from "../components/counselor/CounselorSidebar";

export default function CounselorLayout() {
  const [open, setOpen] = useState(true);
  const location = useLocation();

  const title = useMemo(() => {
    if (location.pathname.includes("/counselor/scheduling")) return "Counselor Portal";
    if (location.pathname.includes("/counselor/logs")) return "Counselor Portal";
    return "Counselor Portal";
  }, [location.pathname]);

  return (
    <div className="appShell counselorShell">
      <CounselorSidebar open={open} onToggle={() => setOpen((v) => !v)} />
      <div className="appMain">
        <Topbar title={title} onMenu={() => setOpen((v) => !v)} />
        <motion.main
          className="appContent counselorContent"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
        >
          <Outlet />
        </motion.main>
      </div>
    </div>
  );
}