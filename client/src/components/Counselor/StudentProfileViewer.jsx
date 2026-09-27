import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Search, AlertTriangle, BookOpen, Target, Brain, ChevronRight } from "lucide-react";
import { Card, Chip, Button, Spinner } from "../../ui";
import { api } from "../../services/api";
import toast from "react-hot-toast";

/**
 * Feature #1: Student Profile Viewer
 * Lists all assigned students with a detail drawer showing:
 * interests, system-recommended courses, completed courses, test scores,
 * and auto-generated strength/weakness summary.
 */
export default function StudentProfileViewer({ onSelectStudent }) {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    loadStudents();
  }, []);

  const loadStudents = async () => {
    try {
      setLoading(true);
      const data = await api.counselor.getStudents();
      setStudents(data.students || []);
    } catch (err) {
      toast.error("Failed to load students");
    } finally {
      setLoading(false);
    }
  };

  const openDetail = async (student) => {
    setSelectedStudent(student);
    setDetailLoading(true);
    try {
      const data = await api.counselor.getStudentDetail(student._id);
      setDetail(data);
    } catch (err) {
      toast.error("Failed to load student details");
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetail = () => {
    setSelectedStudent(null);
    setDetail(null);
  };

  const filteredStudents = students.filter((s) => {
    const q = searchQuery.toLowerCase();
    return (
      (s.fullName || "").toLowerCase().includes(q) ||
      (s.email || "").toLowerCase().includes(q) ||
      (s.major || "").toLowerCase().includes(q)
    );
  });

  if (loading) {
    return (
      <div className="center" style={{ padding: 60 }}>
        <Spinner size={32} />
        <div className="muted mt12">Loading students...</div>
      </div>
    );
  }

  return (
    <>
      <div className="pageHeader">
        <h2 className="h2">Student Profiles</h2>
        <p className="muted">View and manage your assigned students.</p>
      </div>

      <Card className="cardPad">
        <div className="rowBetween">
          <div>
            <div className="cardTitle">Assigned Students</div>
            <div className="muted">{students.length} student{students.length !== 1 ? "s" : ""} in your roster</div>
          </div>
          <div className="tableTools">
            <div className="searchWrap" style={{ minWidth: 240 }}>
              <Search size={16} style={{ color: "rgba(11,18,32,0.45)" }} />
              <input
                className="search"
                placeholder="Search by name, email, or major..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                maxLength={100}
              />
            </div>
          </div>
        </div>

        <div className="table mt16">
          <div className="tr th">
            <div>Student</div>
            <div>Major</div>
            <div>CGPA</div>
            <div>Semester</div>
            <div>Skills</div>
            <div>Actions</div>
          </div>

          {filteredStudents.length === 0 ? (
            <div className="tr row">
              <div className="muted" style={{ padding: "16px 0" }}>
                {students.length === 0 ? "No students assigned to you yet." : "No students matching your search."}
              </div>
            </div>
          ) : (
            filteredStudents.map((s, i) => {
              const cgpa = s.academicRepository?.cgpa;
              const semester = s.academicRepository?.currentSemester;
              const skillCount = s.aiIntelligenceHub?.verifiedSkills?.length || 0;
              const gapCount = s.aiIntelligenceHub?.skillGapReport?.identifiedGaps?.length || 0;

              return (
                <motion.button
                  key={s._id}
                  className="tr row"
                  onClick={() => openDetail(s)}
                  type="button"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03 }}
                >
                  <div>
                    <div className="b">{s.fullName}</div>
                    <div className="muted tiny">{s.email}</div>
                  </div>
                  <div>{s.major || "Computer Science"}</div>
                  <div>
                    <span className="b">{cgpa != null ? cgpa.toFixed(2) : "—"}</span>
                    <span className="muted"> / 4.0</span>
                  </div>
                  <div>{semester || "—"}</div>
                  <div>
                    <Chip tone={gapCount >= 3 ? "danger" : skillCount > 0 ? "success" : "neutral"}>
                      {skillCount} verified{gapCount > 0 ? ` · ${gapCount} gaps` : ""}
                    </Chip>
                  </div>
                  <div>
                    <ChevronRight size={16} style={{ color: "rgba(11,18,32,0.4)" }} />
                  </div>
                </motion.button>
              );
            })
          )}
        </div>
      </Card>

      {/* Student Detail Drawer */}
      <AnimatePresence>
        {selectedStudent && (
          <>
            <motion.div className="drawerOverlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={closeDetail} />
            <motion.aside
              className="drawer"
              initial={{ x: 520, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 520, opacity: 0 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
            >
              <div className="rowBetween">
                <div>
                  <div className="drawerName">{selectedStudent.fullName}</div>
                  <div className="muted">{selectedStudent.email}</div>
                </div>
                <button className="iconBtn" onClick={closeDetail} aria-label="Close"><X size={18} /></button>
              </div>

              {detailLoading ? (
                <div className="center mt16"><Spinner size={28} /></div>
              ) : detail ? (
                <>
                  {/* Quick Stats */}
                  <div className="drawerStats mt16">
                    <Card className="cardPad">
                      <div className="muted tiny">CGPA</div>
                      <div className="statBig">{detail.student?.academicRepository?.cgpa?.toFixed(2) || "—"} <span className="muted">/ 4.0</span></div>
                    </Card>
                    <Card className="cardPad">
                      <div className="muted tiny">SEMESTER</div>
                      <div className="statBig">{detail.student?.academicRepository?.currentSemester || "—"}</div>
                    </Card>
                    <Card className="cardPad">
                      <div className="muted tiny">COURSES</div>
                      <div className="statBig">{detail.student?.academicRepository?.transcript?.length || 0}</div>
                    </Card>
                  </div>

                  {/* Interests */}
                  {detail.student?.interests?.length > 0 && (
                    <Card className="cardPad mt12">
                      <div className="cardTitle" style={{ fontSize: 14 }}>
                        <Target size={14} style={{ marginRight: 6, verticalAlign: -2 }} />Interests
                      </div>
                      <div className="tagRow mt8">
                        {detail.student.interests.map((tag, i) => (
                          <Chip key={i} tone="info">{tag}</Chip>
                        ))}
                      </div>
                    </Card>
                  )}

                  {/* Career Goals */}
                  {detail.student?.careerGoals?.length > 0 && (
                    <Card className="cardPad mt12">
                      <div className="cardTitle" style={{ fontSize: 14 }}>
                        <Brain size={14} style={{ marginRight: 6, verticalAlign: -2 }} />Career Goals
                      </div>
                      <div className="tagRow mt8">
                        {detail.student.careerGoals.map((goal, i) => (
                          <Chip key={i} tone="neutral">{goal}</Chip>
                        ))}
                      </div>
                    </Card>
                  )}

                  {/* Strengths & Weaknesses */}
                  <Card className="cardPad mt12">
                    <div className="cardTitle" style={{ fontSize: 14 }}>Strengths & Weaknesses</div>
                    {detail.summary?.strengths?.length > 0 && (
                      <div className="mt8">
                        <div className="muted tiny" style={{ fontWeight: 900 }}>STRENGTHS</div>
                        {detail.summary.strengths.map((s, i) => (
                          <div key={i} className="mt6" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <span>{s.skill}</span>
                            <Chip tone="success">{s.score}%</Chip>
                          </div>
                        ))}
                      </div>
                    )}
                    {detail.summary?.weaknesses?.length > 0 && (
                      <div className="mt12">
                        <div className="muted tiny" style={{ fontWeight: 900 }}>WEAKNESSES / GAPS</div>
                        {detail.summary.weaknesses.map((w, i) => (
                          <div key={i} className="mt6" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <span>{w.skill}</span>
                            {w.score != null ? (
                              <Chip tone="danger">{w.score}%</Chip>
                            ) : (
                              <Chip tone="danger">Gap</Chip>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {(!detail.summary?.strengths?.length && !detail.summary?.weaknesses?.length) && (
                      <div className="muted mt8">No assessment data available yet.</div>
                    )}
                  </Card>

                  {/* System Recommendations */}
                  <Card className="cardPad mt12">
                    <div className="cardTitle" style={{ fontSize: 14 }}>
                      <BookOpen size={14} style={{ marginRight: 6, verticalAlign: -2 }} />System Recommendations
                    </div>
                    {detail.systemRecommendations?.length > 0 ? (
                      detail.systemRecommendations.slice(0, 5).map((rec, i) => (
                        <div key={rec._id || i} className="mt8" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <div>
                            <div className="b" style={{ fontSize: 13 }}>
                              {rec.courseId?.title || "External"} {rec.courseId?.courseCode ? `(${rec.courseId.courseCode})` : ""}
                            </div>
                            {rec.reason && <div className="muted tiny">{rec.reason}</div>}
                          </div>
                          {rec.relevanceScore && <Chip tone="info">{rec.relevanceScore}%</Chip>}
                        </div>
                      ))
                    ) : (
                      <div className="muted mt8">No system recommendations yet.</div>
                    )}
                  </Card>

                  {/* Action Buttons */}
                  <div className="rowBetween mt16">
                    <Button variant="outline" onClick={() => { closeDetail(); onSelectStudent && onSelectStudent(selectedStudent._id, "recommendations"); }}>
                      Edit Roadmap
                    </Button>
                    <Button variant="outline" onClick={() => { closeDetail(); onSelectStudent && onSelectStudent(selectedStudent._id, "notes"); }}>
                      Add Note
                    </Button>
                    <Button onClick={() => { closeDetail(); onSelectStudent && onSelectStudent(selectedStudent._id, "messages"); }}>
                      Message
                    </Button>
                  </div>
                </>
              ) : (
                <div className="muted mt16">Unable to load details.</div>
              )}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
