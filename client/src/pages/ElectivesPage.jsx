import React from "react";
import { motion } from "framer-motion";
import Card from "../components/ui/Card";
import Chip from "../components/ui/Chip";
import ElectiveCard from "../components/electives/ElectiveCard";
import SafetyNetCard from "../components/electives/SafetyNetCard";
import { electives, safetyNet } from "../data/mockData";

export default function ElectivesPage() {
  return (
    <div className="page">
      <div className="pageHeader rowBetween">
        <div>
          <h2 className="h2">Elective Recommendation Engine</h2>
          <p className="muted">
            AI-driven course suggestions matched to your career trajectory.
          </p>
        </div>
        <Chip tone="neutral">Career Goal: <b style={{ marginLeft: 6 }}>Data Scientist</b></Chip>
      </div>

      <div className="gridMain">
        <div className="gridLeft">
          <Card className="cardPad">
            <div className="cardTitle">University Electives</div>
            <div className="divider mt12" />
            <div className="stack12 mt12">
              {electives.map((e, idx) => (
                <motion.div
                  key={e.code}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.06, duration: 0.35, ease: "easeOut" }}
                >
                  <ElectiveCard item={e} />
                </motion.div>
              ))}
            </div>
          </Card>
        </div>

        <div className="gridRight">
          <SafetyNetCard safety={safetyNet} />
        </div>
      </div>
    </div>
  );
}