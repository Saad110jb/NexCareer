import React, { useMemo } from "react";
import { useParams } from "react-router-dom";
import { BarChart3, Users, Shield, Bell } from "lucide-react";
import { Button, Card, Chip, Page, Shell } from "../ui";

export default function Admin() {
  const { view } = useParams();
  const current = view || "overview";

  const navItems = useMemo(
    () => [
      { to: "/admin/overview", label: "Overview", icon: <BarChart3 size={18} /> },
      { to: "/admin/users", label: "Users", icon: <Users size={18} /> },
      { to: "/admin/alerts", label: "Alerts", icon: <Bell size={18} /> },
      { to: "/admin/policy", label: "Policy", icon: <Shield size={18} /> },
    ],
    []
  );

  return (
    <Shell accent="slate" brandSub="Admin" title="Admin Console" navItems={navItems}>
      <Page>
        {current === "overview" && <AdminOverview />}
        {current === "users" && <AdminUsers />}
        {current === "alerts" && <AdminAlerts />}
        {current === "policy" && <AdminPolicy />}
      </Page>
    </Shell>
  );
}

function AdminOverview() {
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
    </>
  );
}

function AdminUsers() {
  const users = [
    { name: "Ayesha", role: "COUNSELOR", email: "advisor@nu.edu.pk" },
    { name: "Saood", role: "STUDENT", email: "student.id@nu.edu.pk" },
    { name: "Admin", role: "ADMIN", email: "admin@nu.edu.pk" },
  ];

  return (
    <>
      <div className="pageHeader rowBetween">
        <div>
          <h2 className="h2">User Management</h2>
          <p className="muted">Create users, assign roles, deactivate access (mock).</p>
        </div>
        <Button>Create User</Button>
      </div>

      <Card className="cardPad">
        <div className="table">
          <div className="tr th" style={{ gridTemplateColumns: "1.5fr 1fr 1.8fr 0.8fr" }}>
            <div>Name</div><div>Role</div><div>Email</div><div>Action</div>
          </div>
          {users.map((u) => (
            <div key={u.email} className="tr" style={{ gridTemplateColumns: "1.5fr 1fr 1.8fr 0.8fr" }}>
              <div className="b">{u.name}</div>
              <div><Chip tone="neutral">{u.role}</Chip></div>
              <div className="muted">{u.email}</div>
              <div><Button variant="outline">Edit</Button></div>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}

function AdminAlerts() {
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

function AdminPolicy() {
  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Policy</h2>
        <p className="muted">Access policy templates and audit rules (mock).</p>
      </div>
      <Card className="cardPad">
        <div className="cardTitle">Role Policy</div>
        <div className="muted mt8">Define capabilities per role (RBAC). Wire to backend later.</div>
        <div className="tagRow mt12">
          <Chip tone="info">read</Chip>
          <Chip tone="info">write</Chip>
          <Chip tone="neutral">approve</Chip>
          <Chip tone="neutral">audit</Chip>
        </div>
      </Card>
    </>
  );
}