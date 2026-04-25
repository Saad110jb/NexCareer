import React from "react";
import { Outlet } from "react-router-dom";
import { motion } from "framer-motion";

export default function AuthLayout() {
  return (
    <div className="authRoot">
      <div className="authBg" />
      <motion.div
        className="authStage"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
      >
        <Outlet />
      </motion.div>
    </div>
  );
}