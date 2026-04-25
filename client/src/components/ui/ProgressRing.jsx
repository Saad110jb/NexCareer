import React from "react";

export default function ProgressRing({ value = 0, size = 56 }) {
  const clamped = Math.max(0, Math.min(100, value));
  const style = {
    width: size,
    height: size,
    background: `conic-gradient(var(--green) ${clamped * 3.6}deg, rgba(15, 23, 42, 0.10) 0deg)`,
  };

  return (
    <div className="ring" style={style} aria-label={`Match score ${clamped}%`}>
      <div className="ringInner">
        <span className="ringText">{clamped}%</span>
      </div>
    </div>
  );
}