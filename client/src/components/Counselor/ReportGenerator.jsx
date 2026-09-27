import React, { useState } from "react";
import { FileDown, FileText, Loader } from "lucide-react";
import { Card, Chip, Button, Spinner } from "../../ui";
import { api } from "../../services/api";
import toast from "react-hot-toast";

/**
 * Feature #7: Report Generation
 * Generate a downloadable DOCX report per student including:
 * roadmap, counselor feedback/notes, and performance summary.
 */
export default function ReportGenerator({ students }) {
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [generating, setGenerating] = useState(false);

  const handleGenerate = async () => {
    if (!selectedStudentId) {
      toast.error("Please select a student");
      return;
    }

    try {
      setGenerating(true);
      const blob = await api.counselor.downloadReport(selectedStudentId);

      // Trigger download
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      const studentName = students?.find((s) => s._id === selectedStudentId)?.fullName || "Student";
      a.href = url;
      a.download = `NexCareer_Report_${studentName.replace(/[^a-zA-Z0-9]/g, "_")}.docx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      toast.success("Report downloaded successfully");
    } catch (err) {
      toast.error("Failed to generate report");
    } finally {
      setGenerating(false);
    }
  };

  const selectedStudent = students?.find((s) => s._id === selectedStudentId);

  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Report Generation</h2>
        <p className="muted">Generate downloadable performance reports for your students.</p>
      </div>

      <Card className="cardPad">
        <div className="rowBetween" style={{ alignItems: "center" }}>
          <div>
            <div className="cardTitle">Generate Student Report</div>
            <div className="muted mt6">
              Reports include: student info, performance summary, system & counselor recommendations, and counselor notes.
            </div>
          </div>
          <FileText size={32} style={{ color: "rgba(37,99,235,0.5)", flexShrink: 0 }} />
        </div>
      </Card>

      <Card className="cardPad mt16">
        <div className="cardTitle" style={{ fontSize: 14 }}>Select Student</div>
        <select
          value={selectedStudentId}
          onChange={(e) => setSelectedStudentId(e.target.value)}
          style={{
            width: "100%",
            padding: "12px 14px",
            borderRadius: 14,
            border: "1px solid rgba(11,18,32,0.12)",
            background: "rgba(255,255,255,0.92)",
            fontWeight: 700,
            fontSize: 14,
            marginTop: 10,
          }}
        >
          <option value="">-- Select a student --</option>
          {(students || []).map((s) => (
            <option key={s._id} value={s._id}>
              {s.fullName} — {s.email}
            </option>
          ))}
        </select>

        {selectedStudent && (
          <div
            className="mt16"
            style={{
              padding: 16,
              background: "rgba(37,99,235,0.04)",
              borderRadius: 14,
              border: "1px solid rgba(37,99,235,0.10)",
            }}
          >
            <div className="b">{selectedStudent.fullName}</div>
            <div className="muted tiny mt6">{selectedStudent.email}</div>
            <div className="mt8" style={{ display: "flex", gap: 8 }}>
              <Chip tone="neutral">{selectedStudent.major || "CS"}</Chip>
              {selectedStudent.academicRepository?.cgpa > 0 && (
                <Chip tone="info">CGPA: {selectedStudent.academicRepository.cgpa.toFixed(2)}</Chip>
              )}
            </div>
          </div>
        )}

        <div className="mt16" style={{ display: "flex", justifyContent: "flex-end", gap: 12 }}>
          <Button
            onClick={handleGenerate}
            disabled={!selectedStudentId || generating}
            style={{ padding: "12px 24px" }}
          >
            {generating ? (
              <>
                <Spinner size={16} /> Generating...
              </>
            ) : (
              <>
                <FileDown size={16} style={{ marginRight: 6 }} /> Download DOCX Report
              </>
            )}
          </Button>
        </div>
      </Card>

      {/* Report Contents Preview */}
      <Card className="cardPad mt16">
        <div className="cardTitle" style={{ fontSize: 14 }}>Report Contents</div>
        <div className="mt12">
          {[
            { label: "Student Information", desc: "Name, email, university, major, CGPA, semester, interests, career goals" },
            { label: "Performance Summary", desc: "Verified skills with proficiency scores, identified skill gaps" },
            { label: "System Recommendations", desc: "AI-generated course suggestions with relevance scores and reasons" },
            { label: "Counselor Roadmap", desc: "Counselor-approved, modified, or added recommendations with status" },
            { label: "Counselor Notes", desc: "All timestamped feedback entries with type (general/advice/warning)" },
          ].map((item, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                gap: 12,
                padding: "10px 0",
                borderBottom: i < 4 ? "1px solid rgba(11,18,32,0.06)" : "none",
                alignItems: "flex-start",
              }}
            >
              <div
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 8,
                  background: "rgba(37,99,235,0.08)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--blue)",
                  fontWeight: 900,
                  fontSize: 13,
                  flexShrink: 0,
                }}
              >
                {i + 1}
              </div>
              <div>
                <div className="b" style={{ fontSize: 13 }}>{item.label}</div>
                <div className="muted tiny">{item.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Format Info */}
      <div className="muted mt16" style={{ fontSize: 12, fontStyle: "italic", padding: "8px 12px", background: "rgba(37,99,235,0.04)", borderRadius: 10 }}>
        📄 Reports are generated in DOCX format (Microsoft Word), consistent with the existing <code>docx</code> package
        used in this project. The file can be opened in Word, Google Docs, or LibreOffice.
      </div>
    </>
  );
}
