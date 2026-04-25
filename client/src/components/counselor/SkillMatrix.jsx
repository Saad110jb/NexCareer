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

export default function SkillMatrix({ labels, values }) {
  const data = {
    labels,
    datasets: [
      {
        label: "Skill Alignment",
        data: values,
        borderColor: "rgba(34, 197, 94, 1)",
        backgroundColor: "rgba(34, 197, 94, 0.18)",
        pointBackgroundColor: "rgba(34, 197, 94, 1)",
        borderWidth: 2,
      },
    ],
  };

  const options = {
    responsive: true,
    plugins: { legend: { display: false } },
    scales: {
      r: {
        beginAtZero: true,
        suggestedMax: 100,
        grid: { color: "rgba(15, 23, 42, 0.10)" },
        angleLines: { color: "rgba(15, 23, 42, 0.10)" },
        pointLabels: { color: "rgba(15,23,42,0.75)", font: { size: 12 } },
        ticks: { display: false },
      },
    },
  };

  return (
    <Card className="cardPad">
      <div className="cardTitle">Skill Alignment Matrix</div>
      <div style={{ height: 260, marginTop: 10 }}>
        <Radar data={data} options={options} />
      </div>
    </Card>
  );
}