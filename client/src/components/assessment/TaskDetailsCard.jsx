import React from "react";
import Card from "../ui/Card";
import Chip from "../ui/Chip";

export default function TaskDetailsCard({ task }) {
  return (
    <Card className="cardPad">
      <div className="cardTitle">Task Details</div>
      <div className="muted mt10" style={{ whiteSpace: "pre-wrap" }}>
        {task.description}
      </div>

      <div className="mt16">
        <div className="muted tiny">INPUT EXAMPLE</div>
        <pre className="codeBlock">
{JSON.stringify(task.inputExample, null, 2)}
        </pre>

        <div className="tagRow">
          <Chip tone="neutral">Dictionaries</Chip>
          <Chip tone="neutral">Sorting</Chip>
        </div>
      </div>
    </Card>
  );
}