import React from "react";
import { Bell, Search, Settings } from "lucide-react";
import { motion } from "framer-motion";

export default function Topbar({ title, onMenu }) {
  return (
    <header className="topbar">
      <div className="topbarLeft">
        <button className="hamburger" onClick={onMenu} aria-label="Menu">
          <span />
          <span />
          <span />
        </button>
        <h1 className="topbarTitle">{title}</h1>
      </div>

      <div className="topbarRight">
        <div className="searchWrap">
          <Search size={16} />
          <input className="search" placeholder="Search insights..." />
        </div>

        <motion.button className="iconBtn" whileHover={{ y: -1 }} whileTap={{ scale: 0.98 }}>
          <Bell size={18} />
        </motion.button>

        <motion.button className="iconBtn" whileHover={{ y: -1 }} whileTap={{ scale: 0.98 }}>
          <Settings size={18} />
        </motion.button>

        <div className="avatar" title="User">
          <span>U</span>
        </div>
      </div>
    </header>
  );
}