import React from "react";
import Card from "../ui/Card";
import { Radar } from "react-chartjs-2";
import {
  Chart as ChartJS,
  RadialLinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
} from "chart.js";

ChartJS.register(RadialLinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

export default function SkillRadarChart({ labels, market, yours }) {
  const data = {
    labels,
    datasets: [
      {
        label: "Market Required",
        data: market,
        borderColor: "rgba(37, 99, 235, 1)",
        backgroundColor: "rgba(37, 99, 235, 0.15)",
        pointBackgroundColor: "rgba(37, 99, 235, 1)",
        borderWidth: 2,
      },
      {
        label: "Your Skills",
        data: yours,
        borderColor: "rgba(34, 197, 94, 1)",
        backgroundColor: "rgba(34, 197, 94, 0.18)",
        pointBackgroundColor: "rgba(34, 197, 94, 1)",
        borderWidth: 2,
      },
    ],
  };

  const options = {
    responsive: true,
    plugins: {
      legend: { position: "top", labels: { boxWidth: 10, boxHeight: 10 } },
      tooltip: { enabled: true },
    },
    scales: {
      r: {
        beginAtZero: true,
        suggestedMax: 100,
        grid: { color: "rgba(15, 23, 42, 0.10)" },
        angleLines: { color: "rgba(15, 23, 42, 0.10)" },
        pointLabels: { color: "rgba(15, 23, 42, 0.75)", font: { size: 12 } },
        ticks: { display: false },
      },
    },
  };

  return (
    <Card className="cardPad">
      <div className="cardHeaderRow">
        <div>
          <div className="cardTitle">Skill Gap Radar Chart</div>
          <div className="cardSub">Data Scientist Role Analysis</div>
        </div>
      </div>

      <div style={{ height: 360 }}>
        <Radar data={data} options={options} />
      </div>
    </Card>
  );
}