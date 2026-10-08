import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  Calendar,
  Check,
  Clock,
  Download,
  ListTodo,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuthStore } from '../store/authStore';
import { BrandLogo } from '../components/BrandLogo';

type CounselorStudent = { id: string; full_name: string; batch?: string; department?: string };
type ActionItem = { id: string; task: string; priority?: string; completed?: boolean };

type CounselorOverview = {
  student: CounselorStudent;
  profile: { cgpa?: number; current_semester?: number; profile_completeness?: number };
  prediction?: { top_paths?: { career_id: string; probability: number }[] };
  gap?: { coverage_pct?: number; required?: { skill_id: string; gap: number; priority: number }[] };
  recommendations?: { id?: string; items?: { course_id: string; title: string; score: number }[]; orphaned_overrides?: unknown[] };
  risk_flags?: { id: string; severity: string; types: string[]; status: string }[];
  notes?: { id: string; body: string; visibility: string; tags?: string[]; action_items?: ActionItem[]; created_at: string }[];
  enrollments?: { id?: string; _id?: string; course_id?: string; course_code?: string; course_title?: string; credit_hours?: number; enrolled_at?: string }[];
};

type MeetingItem = {
  id?: string;
  _id?: string;
  title: string;
  scheduled_at: string;
  duration_min: number;
  meeting_type: 'in_person' | 'virtual';
  location_or_url: string;
  agenda?: string;
  status: 'requested' | 'scheduled' | 'completed' | 'cancelled';
  initiated_by?: string;
};

type AiBriefing = {
  source?: string;
  model?: string;
  briefing_bullets?: string[];
  generated_at?: string;
};

export function CounselorDashboardPage() {
  const user = useAuthStore((state) => state.user);
  const [students, setStudents] = useState<CounselorStudent[]>([]);
  const [selected, setSelected] = useState('');
  const [overview, setOverview] = useState<CounselorOverview | null>(null);
  const [alignment, setAlignment] = useState<{ alignment_score: number; courses: { course_code: string; course_title: string; label: string; similarity: number }[]; data_stale: boolean } | null>(null);

  // Notes state
  const [note, setNote] = useState('');
  const [visibility, setVisibility] = useState<'counselor_only' | 'shared'>('counselor_only');
  const [selectedTag, setSelectedTag] = useState('career_guidance');
  const [actionItems, setActionItems] = useState<ActionItem[]>([]);
  const [newActionText, setNewActionText] = useState('');

  // Meetings state
  const [meetings, setMeetings] = useState<MeetingItem[]>([]);
  const [showMeetingModal, setShowMeetingModal] = useState(false);
  const [meetingTitle, setMeetingTitle] = useState('1-on-1 Academic & Career Review');
  const [meetingDate, setMeetingDate] = useState('');
  const [meetingTime, setMeetingTime] = useState('14:00');
  const [meetingDuration, setMeetingDuration] = useState(30);
  const [meetingType, setMeetingType] = useState<'in_person' | 'virtual'>('in_person');
  const [meetingLocation, setMeetingLocation] = useState('Room 304, CS Dept');
  const [meetingAgenda, setMeetingAgenda] = useState('');

  // AI Briefing state
  const [briefing, setBriefing] = useState<AiBriefing | null>(null);
  const [loadingBriefing, setLoadingBriefing] = useState(false);
  const [showBriefingCard, setShowBriefingCard] = useState(false);

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [reportState, setReportState] = useState('');
  const [reportId, setReportId] = useState('');

  useEffect(() => {
    api.get('/counselor/students?page=1&page_size=100')
      .then(({ data }) => {
        setStudents(data.items ?? []);
        if (data.items?.[0]) setSelected(data.items[0].id);
      })
      .catch(() => setError('Assigned students could not be loaded.'));
  }, []);

  useEffect(() => {
    if (!selected) {
      setOverview(null);
      setMeetings([]);
      setBriefing(null);
      return;
    }
    setError('');
    setSuccessMsg('');
    setBriefing(null);
    setShowBriefingCard(false);

    Promise.all([
      api.get(`/counselor/students/${selected}/overview`).then(({ data }) => setOverview(data)),
      api.get(`/counselor/students/${selected}/alignment`).then(({ data }) => setAlignment(data)).catch(() => setAlignment(null)),
      api.get(`/counselor/meetings?student_id=${selected}`).then(({ data }) => setMeetings(data.items ?? [])).catch(() => setMeetings([])),
    ]).catch(() => setError('Student details could not be loaded.'));
  }, [selected]);

  if (!user) return <Navigate to="/login" replace />;

  async function fetchAiBriefing() {
    if (!selected) return;
    setLoadingBriefing(true);
    setError('');
    try {
      const { data } = await api.get(`/counselor/students/${selected}/ai-briefing`);
      setBriefing(data);
      setShowBriefingCard(true);
    } catch {
      setError('AI Briefing could not be generated. Please try again.');
    } finally {
      setLoadingBriefing(false);
    }
  }

  function handleAddActionItem() {
    if (!newActionText.trim()) return;
    const item: ActionItem = {
      id: `act-${Date.now()}`,
      task: newActionText.trim(),
      priority: 'high',
      completed: false,
    };
    setActionItems([...actionItems, item]);
    setNewActionText('');
  }

  function removeActionItem(id: string) {
    setActionItems(actionItems.filter((i) => i.id !== id));
  }

  async function addNote() {
    if (!selected || !note.trim()) return;
    try {
      const payload = {
        student_id: selected,
        body: note,
        visibility,
        tags: [selectedTag],
        action_items: actionItems,
      };
      await api.post(`/counselor/students/${selected}/notes`, payload);
      const { data } = await api.get(`/counselor/students/${selected}/overview`);
      setOverview(data);
      setNote('');
      setActionItems([]);
      setSuccessMsg('Note and action items saved successfully!');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch {
      setError('Note could not be saved.');
    }
  }

  async function toggleNoteAction(noteId: string, actionId: string, currentCompleted: boolean) {
    try {
      await api.post('/counselor/notes/toggle-action', {
        note_id: noteId,
        action_item_id: actionId,
        completed: !currentCompleted,
      });
      // Refresh overview
      const { data } = await api.get(`/counselor/students/${selected}/overview`);
      setOverview(data);
    } catch {
      setError('Action item status could not be updated.');
    }
  }

  async function scheduleMeeting() {
    if (!selected || !meetingDate || !meetingTime) {
      setError('Please provide meeting date and time.');
      return;
    }
    try {
      const payload = {
        student_id: selected,
        title: meetingTitle,
        scheduled_at: `${meetingDate}T${meetingTime}:00`,
        duration_min: meetingDuration,
        meeting_type: meetingType,
        location_or_url: meetingLocation,
        agenda: meetingAgenda,
      };
      const { data } = await api.post('/counselor/meetings', payload);
      setMeetings([data, ...meetings]);
      setShowMeetingModal(false);
      setMeetingAgenda('');
      setSuccessMsg('Meeting scheduled successfully!');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch {
      setError('Failed to schedule meeting.');
    }
  }

  async function updateMeetingStatus(meetingId: string, newStatus: string) {
    try {
      await api.patch(`/counselor/meetings/${meetingId}`, { status: newStatus });
      setMeetings(meetings.map((m) => ((m.id || m._id) === meetingId ? { ...m, status: newStatus as any } : m)));
      setSuccessMsg(`Meeting marked as ${newStatus}.`);
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch {
      setError('Could not update meeting status.');
    }
  }

  async function setFlag(type: string) {
    if (!selected) return;
    try {
      await api.post(`/counselor/students/${selected}/flags`, { type, severity: 'med', details: { source: 'counselor_review' } });
      const { data } = await api.get(`/counselor/students/${selected}/overview`);
      setOverview(data);
      setSuccessMsg('Risk flag updated.');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch { setError('Risk flag could not be saved.'); }
  }

  async function override(item: { course_id: string; title: string }, action: 'approve' | 'reject') {
    if (!selected || !overview?.recommendations?.id) return;
    try {
      await api.post(`/counselor/students/${selected}/overrides`, {
        recommendation_id: overview.recommendations.id,
        action,
        item_ref: item.course_id,
        payload: action === 'approve' ? { title: item.title } : {},
        note: action === 'approve' ? 'Approved after counselor review.' : 'Rejected after counselor review.',
      });
      const { data } = await api.get(`/counselor/students/${selected}/overview`);
      setOverview(data);
      setSuccessMsg(`Course ${action === 'approve' ? 'endorsed' : 'rejected'}.`);
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch { setError('Recommendation override could not be saved.'); }
  }

  async function downloadReport() {
    if (!selected) return;
    try {
      const { data } = await api.post('/counselor/reports', { type: 'student_progress', student_id: selected, format: 'csv' });
      setReportId(data.id);
      setReportState(data.status);
    } catch { setError('Report could not be queued.'); }
  }

  async function fetchReport(rId: string) {
    try {
      const state = await api.get(`/counselor/reports/${rId}/status`);
      if (state.data.status !== 'completed') {
        setReportState(state.data.status);
        return;
      }
      const { data } = await api.get(`/counselor/reports/${rId}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `student-progress-${selected}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch { setError('Report is not ready to download yet.'); }
  }

  return (
    <main className="counselor-shell">
      <header className="counselor-header">
        <a className="brand-lockup" href="/counselor">
          <BrandLogo variant="full" size="md" />
        </a>
        <div>
          <strong>Counselor workspace</strong>
          <span>{user.full_name}</span>
        </div>
      </header>

      <div className="counselor-content">
        <div className="page-heading">
          <div>
            <p className="eyebrow">ASSIGNED COHORT</p>
            <h1>Student support</h1>
          </div>
          <span className="role-chip">{students.length} assigned</span>
        </div>

        {error && <p className="quality-banner warning-banner" role="alert">{error}</p>}
        {successMsg && <p className="quality-banner" style={{ borderColor: '#10b981', color: '#047857' }}>{successMsg}</p>}

        <div className="counselor-layout">
          <aside className="counselor-roster">
            <h2>Students</h2>
            {students.map((student) => (
              <button
                key={student.id}
                className={selected === student.id ? 'selected' : ''}
                onClick={() => { setSelected(student.id); setError(''); }}
              >
                <strong>{student.full_name}</strong>
                <span>{student.batch ?? 'No batch'} · {student.department ?? 'No department'}</span>
              </button>
            ))}
            {!students.length && <p className="section-empty">No assigned students.</p>}
          </aside>

          {overview ? (
            <section className="counselor-student">
              <div className="counselor-student-heading" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span>{overview.student.batch} · {overview.student.department}</span>
                  <h2>{overview.student.full_name}</h2>
                </div>
                <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
                  <button
                    className="button-primary compact"
                    style={{ background: '#0284c7', borderColor: '#0284c7', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    onClick={() => void fetchAiBriefing()}
                    disabled={loadingBriefing}
                  >
                    <Sparkles size={14} />
                    {loadingBriefing ? 'Synthesizing…' : 'AI Pre-Meeting Brief'}
                  </button>
                  <button
                    className="button-secondary compact"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    onClick={() => setShowMeetingModal(true)}
                  >
                    <Calendar size={14} /> Schedule Session
                  </button>
                  <span className="role-chip">{overview.profile.profile_completeness ?? 0}% profile</span>
                </div>
              </div>

              {/* AI Briefing Intelligence Banner */}
              {showBriefingCard && briefing && (
                <div
                  className="student-section"
                  style={{
                    background: '#f0f9ff',
                    border: '1px solid #7dd3fc',
                    borderRadius: '8px',
                    padding: '1rem',
                    marginBottom: '1rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Sparkles size={16} color="#0284c7" />
                      <strong style={{ color: '#0369a1', fontSize: '0.95rem' }}>
                        AI Counselor Copilot Briefing ({briefing.source || 'Local Qwen-LoRA'})
                      </strong>
                    </div>
                    <button
                      className="icon-button"
                      style={{ padding: '2px', background: 'transparent', border: 'none' }}
                      onClick={() => setShowBriefingCard(false)}
                    >
                      <X size={15} />
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.88rem', color: '#1e293b' }}>
                    {briefing.briefing_bullets?.map((bullet, idx) => (
                      <div key={idx} style={{ display: 'flex', gap: '8px' }}>
                        <span>•</span>
                        <div dangerouslySetInnerHTML={{ __html: bullet.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') }} />
                      </div>
                    ))}
                  </div>
                  <div style={{ marginTop: '0.75rem', display: 'flex', gap: '0.5rem' }}>
                    <button
                      className="button-secondary compact"
                      style={{ fontSize: '0.75rem' }}
                      onClick={() => {
                        const summary = (briefing.briefing_bullets || []).join('\n\n');
                        setNote(summary);
                        setVisibility('counselor_only');
                      }}
                    >
                      Copy to session notes
                    </button>
                  </div>
                </div>
              )}

              <div className="counselor-metrics">
                <div><span>CGPA</span><strong>{overview.profile.cgpa?.toFixed(2) ?? '—'}</strong></div>
                <div><span>SEMESTER</span><strong>{overview.profile.current_semester ?? '—'}</strong></div>
                <div><span>GAP COVERAGE</span><strong>{Math.round(overview.gap?.coverage_pct ?? 0)}%</strong></div>
                <div><span>ALIGNMENT</span><strong>{Math.round(alignment?.alignment_score ?? 0)}%</strong></div>
              </div>

              {alignment?.data_stale && <p className="quality-banner warning-banner">Enrollment data is older than 30 days.</p>}

              <div className="counselor-columns">
                {/* Left Column */}
                <section>
                  <h3>Current direction</h3>
                  {overview.prediction?.top_paths?.slice(0, 3).map((item) => (
                    <div className="snapshot-row" key={item.career_id}>
                      <span>{item.career_id.replaceAll('_', ' ')}</span>
                      <strong>{Math.round(item.probability * 100)}%</strong>
                    </div>
                  ))}

                  <h3>Enrolled electives ({overview.enrollments?.length ?? 0})</h3>
                  {overview.enrollments?.length ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', marginBottom: '1rem' }}>
                      {overview.enrollments.map((enr) => (
                        <div key={enr.id || enr._id || enr.course_code} className="snapshot-row" style={{ background: '#f8fafc', padding: '6px 10px', borderRadius: '4px' }}>
                          <span><strong>{enr.course_code}</strong> · {enr.course_title}</span>
                          <strong style={{ color: '#047857', fontSize: '0.8rem' }}>Enrolled ({enr.credit_hours || 3} CH)</strong>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="section-caption" style={{ marginBottom: '1rem' }}>No enrolled electives recorded yet.</p>
                  )}

                  <h3>Enrollment alignment</h3>
                  {alignment?.courses.map((course) => (
                    <div className="snapshot-row" key={course.course_code}>
                      <span>{course.course_title}</span>
                      <strong>{course.label}</strong>
                    </div>
                  ))}

                  <h3>Risk flags</h3>
                  {overview.risk_flags?.map((flag) => (
                    <div className="snapshot-row" key={flag.id}>
                      <span>{flag.types.join(', ')}</span>
                      <strong>{flag.severity}</strong>
                    </div>
                  ))}

                  <div className="counselor-actions">
                    <button className="button-secondary" onClick={() => void setFlag('high_skill_gap')}>Flag skill gap</button>
                    <button className="button-secondary" onClick={() => void setFlag('stale_profile')}>Flag stale profile</button>
                  </div>

                  {/* Scheduled Meetings List */}
                  <div style={{ marginTop: '1.25rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <h3>Scheduled sessions ({meetings.length})</h3>
                      <button className="button-secondary compact" style={{ fontSize: '0.75rem' }} onClick={() => setShowMeetingModal(true)}>
                        <Plus size={12} /> Book
                      </button>
                    </div>
                    {meetings.length === 0 ? (
                      <p className="section-caption">No sessions scheduled with this student.</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {meetings.map((m) => {
                          const mId = m.id || m._id || '';
                          return (
                            <div key={mId} className="snapshot-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
                                <strong>{m.title}</strong>
                                <span className={`status-pill ${m.status === 'scheduled' ? 'offered' : m.status === 'completed' ? '' : 'revoked'}`} style={{ fontSize: '0.72rem' }}>
                                  {m.status.toUpperCase()}
                                </span>
                              </div>
                              <div style={{ fontSize: '0.78rem', opacity: 0.8, display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                  <Clock size={12} /> {new Date(m.scheduled_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })} ({m.duration_min}m)
                                </span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                  {m.meeting_type === 'virtual' ? <Video size={12} /> : <MapPin size={12} />} {m.location_or_url}
                                </span>
                              </div>
                              {m.status === 'scheduled' && (
                                <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                                  <button className="button-secondary compact" style={{ fontSize: '0.72rem', padding: '2px 6px' }} onClick={() => void updateMeetingStatus(mId, 'completed')}>
                                    <Check size={11} /> Mark completed
                                  </button>
                                  <button className="button-secondary compact" style={{ fontSize: '0.72rem', padding: '2px 6px', color: '#b91c1c' }} onClick={() => void updateMeetingStatus(mId, 'cancelled')}>
                                    Cancel
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <h3 style={{ marginTop: '1.25rem' }}>Reports</h3>
                  <button className="button-secondary" onClick={() => void downloadReport()}>
                    <Download size={15} /> Student progress CSV
                  </button>
                  {reportState && (
                    <p className="section-caption">
                      Report {reportState}
                      {reportId && <button className="text-link" onClick={() => void fetchReport(reportId)}>Download</button>}
                    </p>
                  )}
                </section>

                {/* Right Column: Recommendations, Notes & Action Items */}
                <section>
                  <h3>Recommendations</h3>
                  {overview.recommendations?.items?.map((item) => (
                    <div className="counselor-recommendation" key={item.course_id}>
                      <div>
                        <strong>{item.title}</strong>
                        <span>{Math.round(item.score * 100)} relevance</span>
                      </div>
                      <button className="icon-button approve" aria-label={`Approve ${item.title}`} title="Approve" onClick={() => void override(item, 'approve')}>
                        <Check size={16} />
                      </button>
                      <button className="icon-button danger" aria-label={`Reject ${item.title}`} title="Reject" onClick={() => void override(item, 'reject')}>
                        <X size={16} />
                      </button>
                    </div>
                  ))}

                  <h3 style={{ marginTop: '1.5rem' }}>
                    Session notes & action items for {overview.student.full_name}
                  </h3>
                  <label className="student-textarea">
                    Session advice or notes
                    <textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Type notes, feedback, or guidance here…" />
                  </label>

                  {/* Action items builder */}
                  <div style={{ marginTop: '0.5rem', background: '#f8fafc', padding: '8px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                      <ListTodo size={14} />
                      <strong style={{ fontSize: '0.82rem' }}>Assign Action Items (Visible to Student)</strong>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <input
                        type="text"
                        style={{ flex: 1, padding: '4px 8px', fontSize: '0.82rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                        placeholder="e.g. Retake Python MCQ before Friday…"
                        value={newActionText}
                        onChange={(e) => setNewActionText(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddActionItem(); } }}
                      />
                      <button type="button" className="button-secondary compact" style={{ fontSize: '0.78rem' }} onClick={handleAddActionItem}>
                        Add
                      </button>
                    </div>
                    {actionItems.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '6px' }}>
                        {actionItems.map((act) => (
                          <div key={act.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#ffffff', padding: '4px 8px', borderRadius: '4px', border: '1px solid #e2e8f0', fontSize: '0.8rem' }}>
                            <span>• {act.task}</span>
                            <button type="button" className="icon-button" style={{ border: 'none', background: 'transparent', padding: '2px', color: '#94a3b8' }} onClick={() => removeActionItem(act.id)}>
                              <Trash2 size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="note-actions" style={{ marginTop: '0.75rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <select value={visibility} onChange={(event) => setVisibility(event.target.value as 'counselor_only' | 'shared')}>
                      <option value="counselor_only">🔒 Counselor only (Private)</option>
                      <option value="shared">📢 Shared with student</option>
                    </select>
                    <select value={selectedTag} onChange={(event) => setSelectedTag(event.target.value)}>
                      <option value="career_guidance"># Career Guidance</option>
                      <option value="at_risk"># At Risk</option>
                      <option value="elective_approval"># Elective Approval</option>
                      <option value="graduation_prep"># Graduation Prep</option>
                    </select>
                    <button className="button-primary compact" onClick={() => void addNote()} disabled={!note.trim()}>
                      Save note
                    </button>
                  </div>

                  {/* Notes Timeline */}
                  <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {overview.notes?.map((item) => (
                      <article className="counselor-note" key={item.id} style={{ borderLeft: item.visibility === 'shared' ? '3px solid #10b981' : '3px solid #64748b' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: item.visibility === 'shared' ? '#047857' : '#475569' }}>
                            {item.visibility === 'shared' ? '📢 Shared with student' : '🔒 Counselor only'}
                          </span>
                          <span style={{ fontSize: '0.72rem', opacity: 0.7 }}>
                            {new Date(item.created_at).toLocaleDateString()}
                          </span>
                        </div>
                        <p style={{ margin: '0 0 6px 0', fontSize: '0.88rem' }}>{item.body}</p>

                        {/* Interactive Action Items inside Note */}
                        {item.action_items && item.action_items.length > 0 && (
                          <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '6px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <strong style={{ fontSize: '0.75rem', color: '#475569' }}>Action Checklist:</strong>
                            {item.action_items.map((act) => (
                              <label key={act.id} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', cursor: 'pointer' }}>
                                <input
                                  type="checkbox"
                                  checked={!!act.completed}
                                  onChange={() => void toggleNoteAction(item.id, act.id, !!act.completed)}
                                />
                                <span style={{ textDecoration: act.completed ? 'line-through' : 'none', color: act.completed ? '#94a3b8' : 'inherit' }}>
                                  {act.task}
                                </span>
                              </label>
                            ))}
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                </section>
              </div>
            </section>
          ) : (
            <div className="market-empty">
              <strong>Select an assigned student</strong>
              <span>Student records are limited to your assignment scope.</span>
            </div>
          )}
        </div>
      </div>

      {/* Schedule Meeting Modal */}
      {showMeetingModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100,
            padding: '1rem',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '10px',
              maxWidth: '480px',
              width: '100%',
              padding: '1.5rem',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Calendar size={18} color="#0284c7" />
                <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>Schedule 1-on-1 Session</h3>
              </div>
              <button
                className="icon-button"
                style={{ border: 'none', background: 'transparent' }}
                onClick={() => setShowMeetingModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.85rem' }}>
              <label>
                Meeting Topic / Title
                <input
                  type="text"
                  style={{ width: '100%', padding: '6px 10px', marginTop: '3px', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                  value={meetingTitle}
                  onChange={(e) => setMeetingTitle(e.target.value)}
                />
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                <label>
                  Date
                  <input
                    type="date"
                    style={{ width: '100%', padding: '6px 10px', marginTop: '3px', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                    value={meetingDate}
                    onChange={(e) => setMeetingDate(e.target.value)}
                  />
                </label>
                <label>
                  Time
                  <input
                    type="time"
                    style={{ width: '100%', padding: '6px 10px', marginTop: '3px', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                    value={meetingTime}
                    onChange={(e) => setMeetingTime(e.target.value)}
                  />
                </label>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                <label>
                  Duration
                  <select
                    style={{ width: '100%', padding: '6px 10px', marginTop: '3px', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                    value={meetingDuration}
                    onChange={(e) => setMeetingDuration(Number(e.target.value))}
                  >
                    <option value={15}>15 minutes</option>
                    <option value={30}>30 minutes</option>
                    <option value={45}>45 minutes</option>
                    <option value={60}>60 minutes</option>
                  </select>
                </label>
                <label>
                  Mode
                  <select
                    style={{ width: '100%', padding: '6px 10px', marginTop: '3px', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                    value={meetingType}
                    onChange={(e) => setMeetingType(e.target.value as 'in_person' | 'virtual')}
                  >
                    <option value="in_person">In-Person (Office)</option>
                    <option value="virtual">Virtual (Online Link)</option>
                  </select>
                </label>
              </div>

              <label>
                Location or Video Link
                <input
                  type="text"
                  style={{ width: '100%', padding: '6px 10px', marginTop: '3px', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                  value={meetingLocation}
                  onChange={(e) => setMeetingLocation(e.target.value)}
                  placeholder={meetingType === 'in_person' ? 'e.g. Office 304, CS Department' : 'e.g. https://meet.google.com/xyz'}
                />
              </label>

              <label>
                Agenda / Discussion Points
                <textarea
                  rows={2}
                  style={{ width: '100%', padding: '6px 10px', marginTop: '3px', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                  value={meetingAgenda}
                  onChange={(e) => setMeetingAgenda(e.target.value)}
                  placeholder="Review Full-Stack gap, discuss elective approvals…"
                />
              </label>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button className="button-secondary" onClick={() => setShowMeetingModal(false)}>
                  Cancel
                </button>
                <button className="button-primary" onClick={() => void scheduleMeeting()}>
                  Confirm & Schedule
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <footer className="global-footer">
        NexCareer provides guidance; it does not guarantee job placement or replace human counselors.
      </footer>
    </main>
  );
}