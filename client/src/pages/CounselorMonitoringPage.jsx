import React, { useState } from "react";
import { motion } from "framer-motion";
import AlertCards from "../components/counselor/AlertCards";
import CohortTable from "../components/counselor/CohortTable";
import StudentDrawer from "../components/counselor/StudentDrawer";
import { counselorAlerts, cohortStudents, drawerStudentTemplate } from "../data/mockData";

export default function CounselorMonitoringPage() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selected, setSelected] = useState(null);

  const openStudent = (base) => {
    setSelected({ ...drawerStudentTemplate, ...base });
    setDrawerOpen(true);
  };

  return (
    <div className="page counselorPage">
      <div className="pageHeader">
        <div className="h2">Student Progress Monitor</div>
        <div className="muted">
          Comprehensive overview of student alignment metrics. Review priority alerts immediately to mitigate academic risk.
        </div>
      </div>

      <motion.div
        className="cSectionTitle mt16"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        ⚠ Priority Action: Misalignment Alerts
      </motion.div>

      <AlertCards alerts={counselorAlerts} onOpenStudent={openStudent} />

      <div className="mt16">
        <CohortTable students={cohortStudents} onRowClick={openStudent} />
      </div>

      <StudentDrawer
        open={drawerOpen}
        student={selected}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  );
}