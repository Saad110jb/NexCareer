import React from "react";
import clsx from "clsx";

export default function Chip({ className, tone = "neutral", children }) {
  return <span className={clsx("chip", `chip-${tone}`, className)}>{children}</span>;
}