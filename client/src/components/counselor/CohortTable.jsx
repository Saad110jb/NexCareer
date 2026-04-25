import React from "react";
import Card from "../ui/Card";
import Chip from "../ui/Chip";
import Button from "../ui/Button";

function ScoreBar({ value }) {
  const v = Math.max(0, Math.min(100, value));
  const tone = v >= 80 ? "var(--green)" : v >= 55 ? "rgba(15,23,42,0.55)" : "#b45309";
  return (
    <div className="scoreWrap">
      <div className="scoreNum">{v}%</div>
      <div className="scoreBar">
        <div className="scoreFill" style={{ width: `${v}%`, background: tone }} />
      </div>
    </div>
  );
}

export default function CohortTable({ students, onRowClick }) {
  return (
    <Card className="cardPad">
      <div className="rowBetween">
        <div>
          <div className="cardTitle">Active Cohort Monitoring</div>
          <div className="muted">Showing {students.length} students in your current advising roster.</div>
        </div>

        <div className="cTableTools">
          <input className="cTableSearch" placeholder="Name, ID, or Major..." />
          <Button variant="outline">Filter</Button>
        </div>
      </div>

      <div className="cTable mt16">
        <div className="cTr cTh">
          <div>Student</div>
          <div>Tracked Major</div>
          <div>Alignment Score</div>
          <div>Recent Activity</div>
          <div>Status</div>
          <div>Actions</div>
        </div>

        {students.map((s) => (
          <button key={s.studentId} className="cTr cRow" onClick={() => onRowClick(s)} type="button">
            <div className="cStudentCell">
              <div className="cAvatar">{s.initials}</div>
              <div>
                <div className="cName">{s.name}</div>
                <div className="muted tiny">{s.studentId}</div>
              </div>
            </div>

            <div>{s.major}</div>
            <div><ScoreBar value={s.alignment} /></div>

            <div>
              <div className="cName">{s.recent}</div>
              <div className="muted tiny">{s.recentWhen}</div>
            </div>

            <div>
              <Chip tone={s.statusTone}>{s.status}</Chip>
            </div>

            <div className="cActions">⋮</div>
          </button>
        ))}
      </div>

      <div className="cPager mt12">
        <div className="muted tiny">Showing 1 to {Math.min(4, students.length)} of {students.length} entries</div>
        <div className="cPagerBtns">
          <button className="cPg">Prev</button>
          <button className="cPg cPg-active">1</button>
          <button className="cPg">2</button>
          <button className="cPg">3</button>
          <button className="cPg">Next</button>
        </div>
      </div>
    </Card>
  );
}