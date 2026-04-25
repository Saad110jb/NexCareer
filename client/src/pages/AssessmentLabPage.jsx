import React, { useState } from "react";
import { assessmentTask } from "../data/mockData";
import LabSidebar from "../components/assessment/LabSidebar";
import TaskDetailsCard from "../components/assessment/TaskDetailsCard";
import CodeEditorCard from "../components/assessment/CodeEditorCard";
import { motion } from "framer-motion";

export default function AssessmentLabPage() {
  const [active, setActive] = useState("assessment");

  return (
    <div className="labShell">
      <LabSidebar active={active} onChange={setActive} />

      <div className="labMain">
        <div className="labHeader">
          <div>
            <div className="h2">{assessmentTask.title}</div>
            <div className="muted">{assessmentTask.subtitle}</div>
          </div>
          <div className="timerPill">45:12</div>
        </div>

        <motion.div
          className="labGrid"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
        >
          <TaskDetailsCard task={assessmentTask} />
          <CodeEditorCard starterCode={assessmentTask.starterCode} />
        </motion.div>

        <div className="labFooter">
          <button className="btn btn-outline">← Previous</button>
          <button className="btn btn-primary">Run</button>
        </div>
      </div>
    </div>
  );
}