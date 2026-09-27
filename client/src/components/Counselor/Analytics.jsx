import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { ArrowUpDown, TrendingUp, TrendingDown } from "lucide-react";
import { Card, Chip, Button, Spinner } from "../../ui";
import { api } from "../../services/api";
import toast from "react-hot-toast";

import { Bar } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from "chart.js";
ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

/**
 * Feature #5: Analytics and Comparison
 * Sortable table comparing performance across multiple students.
 * Highlights strong vs weak students based on scoring data.
 */
export default function Analytics() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sortField, setSortField] = useState("avgProficiency");
  const [sortDir, setSortDir] = useState("desc");

  useEffect(() => {
    loadAnalytics();
  }, []);

  const loadAnalytics = async () => {
    try {
      setLoading(true);
      const result = await api.counselor.getAnalytics();
      setData(result);
    } catch (err) {
      toast.error("Failed to load analytics");
    } finally {
      setLoading(false);
    }
  };

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDir("desc");
    }
  };

  if (loading) {
    return (
      <div className="center" style={{ padding: 60 }}>
        <Spinner size={32} />
        <div className="muted mt12">Loading analytics...</div>
      </div>
    );
  }

  if (!data || !data.students?.length) {
    return (
      <>
        <div className="pageHeader">
          <h2 className="h2">Analytics & Comparison</h2>
          <p className="muted">Compare performance across your assigned students.</p>
        </div>
        <Card className="cardPad center">
          <div className="muted" style={{ padding: 40 }}>No students assigned yet. Analytics will appear once students are assigned to you.</div>
        </Card>
      </>
    );
  }

  const students = [...data.students].sort((a, b) => {
    const aVal = a[sortField] ?? 0;
    const bVal = b[sortField] ?? 0;
    return sortDir === "asc" ? aVal - bVal : bVal - aVal;
  });

  // Chart data
  const chartData = {
    labels: students.slice(0, 12).map((s) => s.fullName?.split(" ")[0] || "?"),
    datasets: [
      {
        label: "Avg Proficiency %",
        data: students.slice(0, 12).map((s) => s.avgProficiency),
        backgroundColor: students.slice(0, 12).map((s) =>
          s.isAtRisk ? "rgba(239,68,68,0.7)" : "rgba(34,197,94,0.7)"
        ),
        borderRadius: 8,
        borderSkipped: false,
      },
      {
        label: "CGPA × 25",
        data: students.slice(0, 12).map((s) => Math.round((s.cgpa || 0) * 25)),
        backgroundColor: "rgba(37,99,235,0.5)",
        borderRadius: 8,
        borderSkipped: false,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: "top", labels: { usePointStyle: true, padding: 16 } },
      title: { display: false },
    },
    scales: {
      y: { beginAtZero: true, max: 100, grid: { color: "rgba(11,18,32,0.06)" } },
      x: { grid: { display: false } },
    },
  };

  const SortHeader = ({ field, label }) => (
    <button
      onClick={() => handleSort(field)}
      type="button"
      style={{
        background: "none",
        border: "none",
        cursor: "pointer",
        fontWeight: 900,
        fontSize: 12,
        display: "flex",
        alignItems: "center",
        gap: 4,
        color: sortField === field ? "var(--blue)" : "inherit",
        padding: 0,
      }}
    >
      {label}
      <ArrowUpDown size={12} />
    </button>
  );

  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Analytics & Comparison</h2>
        <p className="muted">Compare performance across your {data.totalStudents} assigned students.</p>
      </div>

      {/* Summary Cards */}
      <div className="grid3">
        <Card className="cardPad hoverLift">
          <div className="muted tiny">TOTAL STUDENTS</div>
          <div className="bigNum">{data.totalStudents}</div>
        </Card>
        <Card className="cardPad hoverLift" style={{ background: "rgba(239,68,68,0.06)" }}>
          <div className="muted tiny">AT RISK</div>
          <div className="bigNum" style={{ color: "#dc2626" }}>{data.atRiskCount}</div>
        </Card>
        <Card className="cardPad hoverLift" style={{ background: "rgba(34,197,94,0.06)" }}>
          <div className="muted tiny">ON TRACK</div>
          <div className="bigNum" style={{ color: "#16a34a" }}>{data.totalStudents - data.atRiskCount}</div>
        </Card>
      </div>

      {/* Performance Chart */}
      <Card className="cardPad mt16">
        <div className="cardTitle">Performance Overview</div>
        <div className="muted">Proficiency scores and CGPA comparison across students.</div>
        <div style={{ height: 300 }} className="mt12">
          <Bar data={chartData} options={chartOptions} />
        </div>
      </Card>

      {/* Sortable Comparison Table */}
      <Card className="cardPad mt16">
        <div className="rowBetween">
          <div className="cardTitle">Student Comparison</div>
          <div className="muted tiny">Click headers to sort</div>
        </div>

        <div className="table mt12">
          <div className="tr th">
            <div><SortHeader field="fullName" label="Student" /></div>
            <div><SortHeader field="cgpa" label="CGPA" /></div>
            <div><SortHeader field="completedCourses" label="Courses" /></div>
            <div><SortHeader field="avgProficiency" label="Proficiency" /></div>
            <div><SortHeader field="skillGapsCount" label="Skill Gaps" /></div>
            <div>Status</div>
          </div>

          {students.map((s, i) => (
            <motion.div
              key={s._id}
              className="tr row"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03 }}
            >
              <div>
                <div className="b">{s.fullName}</div>
                <div className="muted tiny">{s.major || "CS"}</div>
              </div>
              <div>
                <span className="b">{s.cgpa > 0 ? s.cgpa.toFixed(2) : "—"}</span>
              </div>
              <div>{s.completedCourses}</div>
              <div>
                <div className="score">
                  <div className="scoreNum">{s.avgProficiency}%</div>
                  <div className="scoreBar"><div className="scoreFill" style={{ width: `${s.avgProficiency}%` }} /></div>
                </div>
              </div>
              <div>{s.skillGapsCount}</div>
              <div>
                {s.isAtRisk ? (
                  <Chip tone="danger"><TrendingDown size={12} style={{ marginRight: 4 }} /> At Risk</Chip>
                ) : (
                  <Chip tone="success"><TrendingUp size={12} style={{ marginRight: 4 }} /> On Track</Chip>
                )}
              </div>
            </motion.div>
          ))}
        </div>

        {/* Time-series note */}
        <div className="muted mt16" style={{ fontSize: 12, fontStyle: "italic", padding: "8px 12px", background: "rgba(37,99,235,0.04)", borderRadius: 10 }}>
          📊 Note: This shows current-state comparison. Historical progress tracking over time would require
          adding timestamped proficiency snapshots to the Student model (e.g., a <code>proficiencyHistory[]</code> array
          with <code>{"{ date, avgScore }"}</code> entries logged periodically).
        </div>
      </Card>
    </>
  );
}
