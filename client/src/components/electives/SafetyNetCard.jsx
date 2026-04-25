import React from "react";
import Card from "../ui/Card";
import Chip from "../ui/Chip";
import Button from "../ui/Button";

export default function SafetyNetCard({ safety }) {
  return (
    <Card className="cardPad">
      <div className="rowBetween">
        <div className="cardTitle">Remedial Safety Net</div>
        <Chip tone="info">AI</Chip>
      </div>

      <div className="muted mt8">{safety.headline}</div>

      <div className="mt16 stack12">
        {safety.alternatives.map((a) => (
          <div key={a.title} className="altRow">
            <div className="altMain">
              <div className="rowBetween">
                <div className="altTitle">{a.title}</div>
                {a.badge ? <Chip tone="success">{a.badge}</Chip> : null}
              </div>
              <div className="muted">{a.meta}</div>
              <div className="muted tiny mt6">CREDIT TRANSFER</div>
              <div className="altCredit">{a.credit}</div>
            </div>
            <Button variant="outline">{a.actionText}</Button>
          </div>
        ))}
      </div>
    </Card>
  );
}