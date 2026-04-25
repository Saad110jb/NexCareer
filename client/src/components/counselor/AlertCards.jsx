import React from "react";
import { motion } from "framer-motion";
import Card from "../ui/Card";
import Button from "../ui/Button";
import Chip from "../ui/Chip";

export default function AlertCards({ alerts, onOpenStudent }) {
  return (
    <div className="cAlertGrid">
      {alerts.map((a, idx) => (
        <motion.div
          key={a.id}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: idx * 0.06, duration: 0.3, ease: "easeOut" }}
        >
          <Card className="cardPad cAlertCard hoverLift">
            <div className="rowBetween">
              <div>
                <div className="cStudentName">{a.name}</div>
                <div className="muted tiny">ID: {a.studentId}</div>
              </div>
              <Chip tone="danger">{a.badge}</Chip>
            </div>

            <div className="cNotice mt12">
              <b>Alert:</b> {a.alert}
            </div>

            <div className="rowBetween mt16">
              <Button variant="outline" onClick={() => onOpenStudent(a)}>
                Review File
              </Button>
              <Button className="cDarkBtn" onClick={() => onOpenStudent(a)}>
                Schedule Mtg
              </Button>
            </div>
          </Card>
        </motion.div>
      ))}
    </div>
  );
}