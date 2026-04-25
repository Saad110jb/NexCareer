import React from "react";
import Card from "../ui/Card";
import Chip from "../ui/Chip";
import Button from "../ui/Button";
import { motion } from "framer-motion";

export default function ElectiveCard({ item }) {
  const tone = item.status === "WAITLIST" ? "danger" : "success";

  return (
    <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.2 }}>
      <Card className="cardPad hoverLift">
        <div className="rowBetween">
          <div className="muted tiny">{item.code}</div>
          <Chip tone="success">{item.match} Match</Chip>
        </div>

        <div className="cardTitle mt8">{item.title}</div>
        <div className="muted">{item.meta}</div>

        <div className="tagRow mt10">
          {item.tags?.map((t) => (
            <Chip key={t} tone="neutral">{t}</Chip>
          ))}
        </div>

        <div className="rowBetween mt16">
          <Chip tone={tone}>{item.statusText}</Chip>
          <Button variant={item.status === "WAITLIST" ? "outline" : "primary"}>
            {item.actionText}
          </Button>
        </div>
      </Card>
    </motion.div>
  );
}