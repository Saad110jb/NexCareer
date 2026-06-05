import React, { useMemo } from "react";
import { useParams } from "react-router-dom";
import { ShieldCheck, KeyRound, ScrollText, Settings2 } from "lucide-react";
import { Button, Card, Chip, Page, Shell } from "../ui";

export default function SuperAdmin() {
  const { view } = useParams();
  const current = view || "overview";

  const navItems = useMemo(
    () => [
      { to: "/super-admin/overview", label: "Overview", icon: <ShieldCheck size={18} /> },
      { to: "/super-admin/security", label: "Security", icon: <KeyRound size={18} /> },
      { to: "/super-admin/audit", label: "Audit", icon: <ScrollText size={18} /> },
      { to: "/super-admin/system", label: "System", icon: <Settings2 size={18} /> },
    ],
    []
  );

  return (
    <Shell accent="purple" brandSub="Super Admin" title="Governance & Security" navItems={navItems}>
      <Page>
        {current === "overview" && <SAOverview />}
        {current === "security" && <SASecurity />}
        {current === "audit" && <SAAudit />}
        {current === "system" && <SASystem />}
      </Page>
    </Shell>
  );
}

function SAOverview() {
  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Platform Governance</h2>
        <p className="muted">High-sensitivity controls and audit posture (mock).</p>
      </div>

      <div className="grid3">
        <Card className="cardPad hoverLift">
          <div className="muted tiny">SECURITY SCORE</div>
          <div className="bigNum">A-</div>
          <Chip tone="success">Stable</Chip>
        </Card>
        <Card className="cardPad hoverLift">
          <div className="muted tiny">AUDIT EVENTS</div>
          <div className="bigNum">128</div>
          <Chip tone="info">last 24h</Chip>
        </Card>
        <Card className="cardPad hoverLift">
          <div className="muted tiny">POLICY CHANGES</div>
          <div className="bigNum">3</div>
          <Chip tone="danger">review</Chip>
        </Card>
      </div>
    </>
  );
}

function SASecurity() {
  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Security</h2>
        <p className="muted">Keys, sessions, and access boundaries (mock).</p>
      </div>
      <Card className="cardPad">
        <div className="rowBetween">
          <div>
            <div className="cardTitle">Rotation Policy</div>
            <div className="muted">Enforce credential/key rotation.</div>
          </div>
          <Button>Rotate Keys</Button>
        </div>
      </Card>
    </>
  );
}

function SAAudit() {
  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Audit Log</h2>
        <p className="muted">Track actions across roles (mock).</p>
      </div>
      <Card className="cardPad">
        <div className="table">
          <div className="tr th" style={{ gridTemplateColumns: "1.2fr 1fr 2fr" }}>
            <div>Time</div><div>Actor</div><div>Event</div>
          </div>
          {[
            ["10:12", "SUPER_ADMIN", "Changed network access policy"],
            ["09:58", "ADMIN", "Created counselor account"],
            ["09:21", "COUNSELOR", "Opened student file 882-104-CS"],
          ].map((r, i) => (
            <div key={i} className="tr" style={{ gridTemplateColumns: "1.2fr 1fr 2fr" }}>
              <div className="muted">{r[0]}</div>
              <div><Chip tone="neutral">{r[1]}</Chip></div>
              <div className="b">{r[2]}</div>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}

function SASystem() {
  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">System</h2>
        <p className="muted">Feature flags and environment controls (mock).</p>
      </div>
      <Card className="cardPad">
        <div className="cardTitle">Feature Flags</div>
        <div className="tagRow mt12">
          <Chip tone="success">AI_CHAT: ON</Chip>
          <Chip tone="success">ASSESSMENT_LAB: ON</Chip>
          <Chip tone="neutral">PAYMENTS: OFF</Chip>
        </div>
      </Card>
    </>
  );
}