import React from "react";
import clsx from "clsx";
import { motion } from "framer-motion";

export default function Button({ className, variant = "primary", ...props }) {
  return (
    <motion.button
      whileTap={{ scale: 0.98 }}
      whileHover={{ y: -1 }}
      className={clsx("btn", `btn-${variant}`, className)}
      {...props}
    />
  );
}