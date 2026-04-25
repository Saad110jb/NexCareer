import React from "react";
import MentorshipLogEditor from "../components/counselor/MentorshipLogEditor";

export default function CounselorLogsPage() {
  return (
    <div className="page counselorPage">
      <div className="pageHeader">
        <div className="h2">Mentorship Logs</div>
        <div className="muted">Write and save mentorship notes (mock UI, wire API later).</div>
      </div>
      <MentorshipLogEditor onSave={() => {}} />
    </div>
  );
}