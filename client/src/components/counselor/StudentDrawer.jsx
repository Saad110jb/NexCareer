import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import Chip from "../ui/Chip";
import SkillMatrix from "./SkillMatrix";
import ScheduleSessionCard from "./ScheduleSessionCard";
import MentorshipLogEditor from "./MentorshipLogEditor";

export default function StudentDrawer({ open, student, onClose }) {
  return (
    <AnimatePresence>
      {open && student && (
        <>
          <motion.div
            className="drawerOverlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />

          <motion.aside
            className="drawer"
            initial={{ x: 520, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 520, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
          >
            <div className="drawerTop">
              <div>
                <div className="drawerName">{student.name}</div>
                <div className="muted">{student.program} • {student.yearLabel}</div>
              </div>
              <button className="iconBtn" onClick={onClose} aria-label="Close drawer">
                <X size={18} />
              </button>
            </div>

            <div className="drawerStats">
              <div className="statBox">
                <div className="muted tiny">CURRENT CGPA</div>
                <div className="statBig">{student.cgpa} <span className="muted" style={{ fontSize: 14 }}>/ 4.0</span></div>
              </div>
              <div className="statBox">
                <div className="muted tiny">CREDITS</div>
                <div className="statBig">{student.credits} <span className="muted" style={{ fontSize: 14 }}>Earned</span></div>
              </div>
              <div className="statBox statBoxGreen">
                <div className="muted tiny">STATUS</div>
                <Chip tone="success">Aligned</Chip>
              </div>
            </div>

            <div className="predCard">
              <div className="rowBetween">
                <div className="cardTitle">Predicted Career Path</div>
                <Chip tone="info">{student.match}% Match</Chip>
              </div>
              <div className="predInner mt10">
                <div className="predRole">{student.predictedRole}</div>
                <div className="muted">Recommended focus: {student.focus}</div>
              </div>
            </div>

            <div className="drawerGrid mt12">
              <SkillMatrix labels={student.skillLabels} values={student.skillValues} />
              <ScheduleSessionCard />
              <MentorshipLogEditor onSave={() => {}} />
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}