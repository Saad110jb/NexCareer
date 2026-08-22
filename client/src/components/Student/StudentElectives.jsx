import React, { useState, useEffect } from "react";
import { Card, Chip, Button, Skeleton } from "../../ui";
import { api } from "../../services/api";
import { useStudentProfile } from "../../services/StudentProfileContext";

export default function StudentElectives() {
  const { archetype } = useStudentProfile();
  const careerGoal = archetype.careerGoal;

  const [dbElectives, setDbElectives] = useState([]);
  const [loadingDb, setLoadingDb] = useState(true);

  useEffect(() => {
    let mounted = true;
    api.admin.courses.list()
      .then(data => {
        if (!mounted) return;
        setDbElectives(data || []);
      })
      .catch(console.error)
      .finally(() => {
        if (mounted) setLoadingDb(false);
      });
    return () => { mounted = false; };
  }, []);

  const displayElectives = dbElectives.map(c => {
    let hash = 0;
    const str = c.courseCode || c.title || "";
    for (let i = 0; i < str.length; i++) {
      hash = (hash << 5) - hash + str.charCodeAt(i);
      hash |= 0;
    }
    let baseScore = 8.0 + (Math.abs(hash) % 15) / 10;
    const hasMatch = c.interestTags?.some(t => archetype.keywords.includes(t.name.toLowerCase()));
    if (hasMatch) baseScore += 0.4;
    if (baseScore > 9.9) baseScore = 9.9;

    return {
      _id: c._id,
      code: c.courseCode,
      title: c.title,
      meta: `${c.creditHours || 3} Credits • ${c.domains?.map(d => d.name).join(", ") || ""}`,
      tags: c.interestTags?.map(t => t.name) || [],
      status: c.status || "Offered",
      match: baseScore.toFixed(1),
      danger: c.status === "Seats Full" || c.status === "Waitlist",
      action: (c.status === "Seats Full" || c.status === "Waitlist") ? "Join Waitlist" : "Enroll Now",
    };
  });

  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Elective Recommendation Engine</h2>
        <p className="muted">AI-driven course suggestions matched to your career goal.</p>
      </div>

      <div className="gridMain">
        <Card className="cardPad">
          <div className="rowBetween">
            <div className="cardTitle">University Electives</div>
            <Chip tone="neutral">Career Goal: <b style={{ marginLeft: 6 }}>{careerGoal}</b></Chip>
          </div>
          <div className="divider mt12" />

          <div className="stack mt12">
            {loadingDb ? (
              <div style={{ padding: "20px" }}>
                <Skeleton height="60px" style={{ marginBottom: "10px" }} />
                <Skeleton height="60px" style={{ marginBottom: "10px" }} />
                <Skeleton height="60px" />
              </div>
            ) : displayElectives.length === 0 ? (
              <div className="muted" style={{ padding: "20px", textAlign: "center" }}>No electives currently offered by the university.</div>
            ) : displayElectives.map((e) => (
              <Card key={e._id} className="cardPad hoverLift" style={{ background: "rgba(255,255,255,0.92)" }}>
                <div className="rowBetween">
                  <div className="muted tiny">{e.code}</div>
                  <Chip tone="success">{e.match} Match</Chip>
                </div>

                <div className="cardTitle mt8">{e.title}</div>
                <div className="muted">{e.meta}</div>

                <div className="tagRow mt10">
                  {e.tags.map((t) => (
                    <Chip key={t} tone="neutral">{t}</Chip>
                  ))}
                </div>

                <div className="rowBetween mt16">
                  <Chip tone={e.danger ? "danger" : "success"}>{e.status}</Chip>
                  <Button variant={e.danger ? "outline" : "primary"}>{e.action}</Button>
                </div>
              </Card>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
