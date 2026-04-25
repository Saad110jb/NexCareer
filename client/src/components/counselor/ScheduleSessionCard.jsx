import React, { useMemo, useState } from "react";
import Card from "../ui/Card";
import Button from "../ui/Button";

function daysInMonth(y, m) {
  return new Date(y, m + 1, 0).getDate();
}

export default function ScheduleSessionCard() {
  const now = new Date();
  const [year] = useState(now.getFullYear());
  const [month] = useState(now.getMonth());
  const [selected, setSelected] = useState(9);

  const days = useMemo(() => Array.from({ length: daysInMonth(year, month) }, (_, i) => i + 1), [year, month]);

  return (
    <Card className="cardPad">
      <div className="rowBetween">
        <div className="cardTitle">Schedule Session</div>
        <div className="muted">October {year}</div>
      </div>

      <div className="calGrid mt12">
        {["S","M","T","W","T","F","S"].map((d) => (
          <div key={d} className="calHead">{d}</div>
        ))}
        {days.map((d) => (
          <button
            key={d}
            className={`calDay ${d === selected ? "calDay-active" : ""}`}
            onClick={() => setSelected(d)}
            type="button"
          >
            {d}
          </button>
        ))}
      </div>

      <div className="calSelected mt12">
        Selected: <b>Oct {selected}, 2:00 PM</b>
        <Button variant="outline">Change</Button>
      </div>
    </Card>
  );
}