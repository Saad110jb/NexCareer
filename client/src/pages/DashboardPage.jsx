import React from "react";
import { motion } from "framer-motion";
import Card from "../components/ui/Card";
import Chip from "../components/ui/Chip";
import Button from "../components/ui/Button";
import ProgressRing from "../components/ui/ProgressRing";
import SkillRadarChart from "../components/charts/SkillRadarChart";
import { careerMatches, skillRadar } from "../data/mockData";

export default function DashboardPage() {
  return (
    <div className="page">
      <div className="pageHeader">
        <h2 className="h2">AI Career Predictions</h2>
        <p className="muted">
          Based on your recent Assessment Lab results and elective trajectory.
        </p>
      </div>

      <div className="grid3">
        {careerMatches.map((c, idx) => (
          <motion.div
            key={c.title}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.06, duration: 0.35, ease: "easeOut" }}
          >
            <Card className="cardPad hoverLift">
              <div className="rowBetween">
                <div>
                  <div className="cardTitle">{c.title}</div>
                  <div className="cardSub">{c.subtitle}</div>
                </div>
                {c.tag ? <Chip tone="info">{c.tag}</Chip> : null}
              </div>

              <div className="rowBetween mt16">
                <ProgressRing value={c.match} />
                <Button variant="outline">{c.cta ?? "View Path"}</Button>
              </div>
            </Card>
          </motion.div>
        ))}
      </div>

      <div className="gridMain">
        <div className="gridLeft">
          <SkillRadarChart
            labels={skillRadar.labels}
            market={skillRadar.market}
            yours={skillRadar.yours}
          />
        </div>

        <div className="gridRight">
          <Card className="cardPad">
            <div className="cardTitle">Recommended Actions</div>
            <div className="muted mt8">
              Improve SQL fundamentals and build one portfolio project aligned with your Top Match.
            </div>

            <div className="actionsList mt16">
              <div className="actionItem">
                <div className="actionDot" />
                <div>
                  <div className="actionTitle">Update Learning Path</div>
                  <div className="actionSub">Refine the next 14 days plan.</div>
                </div>
              </div>

              <div className="actionItem">
                <div className="actionDot" />
                <div>
                  <div className="actionTitle">Start SQL Micro-Project</div>
                  <div className="actionSub">1–2 hours • build confidence quickly.</div>
                </div>
              </div>
            </div>

            <Button className="mt16" style={{ width: "100%" }}>
              Update Learning Path
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
}