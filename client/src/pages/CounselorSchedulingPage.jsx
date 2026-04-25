import React from "react";
import ScheduleSessionCard from "../components/counselor/ScheduleSessionCard";

export default function CounselorSchedulingPage() {
  return (
    <div className="page counselorPage">
      <div className="pageHeader">
        <div className="h2">Scheduling</div>
        <div className="muted">Manage student sessions (mock UI, connect calendar/slots later).</div>
      </div>
      <ScheduleSessionCard />
    </div>
  );
}