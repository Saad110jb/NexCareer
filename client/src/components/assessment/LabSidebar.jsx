import React from "react";
import clsx from "clsx";

const items = [
  { key: "overview", label: "Overview" },
  { key: "assessment", label: "Assessment" },
  { key: "editor", label: "Code Editor" },
  { key: "progress", label: "Progress" },
  { key: "settings", label: "Settings" },
];

export default function LabSidebar({ active, onChange }) {
  return (
    <div className="labSide">
      <div className="labSideBrand">NexCareer <span className="muted">Skill Assessment Lab</span></div>
      <div className="labNav">
        {items.map((i) => (
          <button
            key={i.key}
            className={clsx("labNavItem", active === i.key && "labNavItem-active")}
            onClick={() => onChange(i.key)}
            type="button"
          >
            {i.label}
          </button>
        ))}
      </div>
      <div className="labUpgrade">
        <button className="btn btn-outline btnWide">Upgrade Plan</button>
      </div>
    </div>
  );
}