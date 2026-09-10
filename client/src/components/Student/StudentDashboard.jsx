import React from "react";
import { motion } from "framer-motion";
import { Radar } from "react-chartjs-2";
import { Card, Chip, Button, ProgressRing } from "../../ui";
import { useStudentProfile } from "../../services/StudentProfileContext";

export default function StudentDashboard({ onExploreRole }) {
  const { archetype } = useStudentProfile();

  const matches = archetype.matches;
  const radar = archetype.radar;
  const radarTitle = archetype.radarTitle;
  const actionBrief = archetype.actionBrief;

  const data = {
    labels: radar.labels,
    datasets: [
      {
        label: "Market Required",
        data: radar.market,
        borderColor: "rgba(37, 99, 235, 1)",
        backgroundColor: "rgba(37, 99, 235, 0.12)",
        borderWidth: 2,
      },
      {
        label: "Your Skills",
        data: radar.yours,
        borderColor: "rgba(34, 197, 94, 1)",
        backgroundColor: "rgba(34, 197, 94, 0.14)",
        borderWidth: 2,
      },
    ],
  };

  const options = {
    responsive: true,
    plugins: { legend: { position: "top" } },
    scales: {
      r: {
        beginAtZero: true,
        suggestedMax: 100,
        ticks: { display: false },
        grid: { color: "rgba(15,23,42,0.10)" },
        angleLines: { color: "rgba(15,23,42,0.10)" },
      },
    },
  };

  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">AI Career Predictions</h2>
        <p className="muted">Based on your profile interests and assessment results — powered by NexAI.</p>
      </div>

      <div className="grid3">
        {matches.map((m, i) => (
          <motion.div
            key={m.title}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06, duration: 0.32, ease: "easeOut" }}
          >
            <Card className="cardPad hoverLift">
              <div className="rowBetween">
                <div>
                  <div className="cardTitle">{m.title}</div>
                  <div className="cardSub">{m.sub}</div>
                </div>
                {m.tag ? <Chip tone="info">{m.tag}</Chip> : null}
              </div>

              <div className="rowBetween mt16">
                <ProgressRing value={m.match} />
                <Button 
                  variant="outline"
                  onClick={() => onExploreRole && onExploreRole(m.title)}
                >
                  {m.cta ?? "View Path"}
                </Button>
              </div>
            </Card>
          </motion.div>
        ))}
      </div>

      <div className="gridMain mt16">
        <Card className="cardPad">
          <div className="cardTitle">Skill Gap Radar</div>
          <div className="muted mt6">{radarTitle}</div>
          <div className="chartWrap">
            <Radar data={data} options={options} />
          </div>
        </Card>

        <Card className="cardPad">
          <div className="cardTitle">NexAI Brief</div>
          <div className="muted mt8">
            <b>Insight:</b> {actionBrief}
          </div>
          <div className="mt16">
            <Chip tone="success">Actionable</Chip>
            <Chip tone="neutral" style={{ marginLeft: 8 }}>Personalized</Chip>
          </div>
        </Card>
      </div>
    </>
  );
}
