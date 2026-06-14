import React from "react";
import { Card, Chip } from "../../ui";

export default function AdminOverview() {
  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Operations Overview</h2>
        <p className="muted">System health, onboarding, and usage metrics (mock).</p>
      </div>

      <div className="grid3">
        <Card className="cardPad hoverLift">
          <div className="muted tiny">ACTIVE USERS</div>
          <div className="bigNum">1,284</div>
          <Chip tone="success">+6.2% weekly</Chip>
        </Card>

        <Card className="cardPad hoverLift">
          <div className="muted tiny">ASSESSMENTS</div>
          <div className="bigNum">312</div>
          <Chip tone="info">avg. 11m</Chip>
        </Card>

        <Card className="cardPad hoverLift">
          <div className="muted tiny">ALERTS</div>
          <div className="bigNum">9</div>
          <Chip tone="danger">needs review</Chip>
        </Card>
      </div>

      <div className="gridMain mt16">
        <Card className="cardPad" style={{ height: "300px", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div className="muted">Activity Chart (Mock)</div>
        </Card>

        <Card className="cardPad stack">
          <div className="cardTitle">Recent Activity</div>
          <div className="muted">Pending verifications: 14</div>
          <div className="muted">New reports: 3</div>
        </Card>
      </div>
    </>
  );
}
