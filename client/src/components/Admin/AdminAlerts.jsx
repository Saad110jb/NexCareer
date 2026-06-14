import React from "react";
import { Card } from "../../ui";

export default function AdminAlerts() {
  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Alerts</h2>
        <p className="muted">Moderation & system notifications (mock).</p>
      </div>
      <Card className="cardPad">
        <div className="cardTitle">No critical alerts</div>
        <div className="muted mt8">Connect backend events later.</div>
      </Card>
    </>
  );
}
