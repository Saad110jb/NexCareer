import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Check, Download, X } from 'lucide-react';
import { api } from '../api/client';
import { useAuthStore } from '../store/authStore';

type CounselorStudent = { id: string; full_name: string; batch?: string; department?: string };
type CounselorOverview = {
  student: CounselorStudent;
  profile: { cgpa?: number; current_semester?: number; profile_completeness?: number };
  prediction?: { top_paths?: { career_id: string; probability: number }[] };
  gap?: { coverage_pct?: number; required?: { skill_id: string; gap: number; priority: number }[] };
  recommendations?: { id?: string; items?: { course_id: string; title: string; score: number }[]; orphaned_overrides?: unknown[] };
  risk_flags?: { id: string; severity: string; types: string[]; status: string }[];
  notes?: { id: string; body: string; visibility: string; created_at: string }[];
};

export function CounselorDashboardPage() {
  const user = useAuthStore((state) => state.user);
  const [students, setStudents] = useState<CounselorStudent[]>([]);
  const [selected, setSelected] = useState('');
  const [overview, setOverview] = useState<CounselorOverview | null>(null);
  const [alignment, setAlignment] = useState<{ alignment_score: number; courses: { course_code: string; course_title: string; label: string; similarity: number }[]; data_stale: boolean } | null>(null);
  const [note, setNote] = useState('');
  const [visibility, setVisibility] = useState<'counselor_only' | 'shared'>('counselor_only');
  const [error, setError] = useState('');
  const [reportState, setReportState] = useState('');
  const [reportId, setReportId] = useState('');

  useEffect(() => {
    api.get('/counselor/students?page=1&page_size=100')
      .then(({ data }) => { setStudents(data.items ?? []); if (data.items?.[0]) setSelected(data.items[0].id); })
      .catch(() => setError('Assigned students could not be loaded.'));
  }, []);

  useEffect(() => {
    if (!selected) { setOverview(null); return; }
    Promise.all([
      api.get(`/counselor/students/${selected}/overview`).then(({ data }) => setOverview(data)),
      api.get(`/counselor/students/${selected}/alignment`).then(({ data }) => setAlignment(data)).catch(() => setAlignment(null)),
    ]).catch(() => setError('Student details could not be loaded.'));
  }, [selected]);

  if (!user) return <Navigate to="/login" replace />;

  async function addNote() {
    if (!selected || !note.trim()) return;
    try {
      const { data } = await api.post(`/counselor/students/${selected}/notes`, { body: note, visibility, tags: [] });
      setOverview((current) => current ? { ...current, notes: [data, ...(current.notes ?? [])] } : current);
      setNote('');
      setError('');
    } catch { setError('Note could not be saved.'); }
  }

  async function setFlag(type: string) {
    if (!selected) return;
    try {
      await api.post(`/counselor/students/${selected}/flags`, { type, severity: 'med', details: { source: 'counselor_review' } });
      const { data } = await api.get(`/counselor/students/${selected}/overview`);
      setOverview(data);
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

  async function fetchReport(reportId: string) {
    try {
      const state = await api.get(`/counselor/reports/${reportId}/status`);
      if (state.data.status !== 'completed') {
        setReportState(state.data.status);
        return;
      }
      const { data } = await api.get(`/counselor/reports/${reportId}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `student-progress-${selected}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch { setError('Report is not ready to download yet.'); }
  }

  return <main className="counselor-shell"><header className="counselor-header"><a className="brand-lockup" href="/counselor"><span className="brand-mark">N</span><span>NexCareer</span></a><div><strong>Counselor workspace</strong><span>{user.full_name}</span></div></header><div className="counselor-content"><div className="page-heading"><div><p className="eyebrow">ASSIGNED COHORT</p><h1>Student support</h1></div><span className="role-chip">{students.length} assigned</span></div>{error && <p className="quality-banner warning-banner" role="alert">{error}</p>}
    <div className="counselor-layout"><aside className="counselor-roster"><h2>Students</h2>{students.map((student) => <button key={student.id} className={selected === student.id ? 'selected' : ''} onClick={() => { setSelected(student.id); setError(''); }}><strong>{student.full_name}</strong><span>{student.batch ?? 'No batch'} · {student.department ?? 'No department'}</span></button>)}{!students.length && <p className="section-empty">No assigned students.</p>}</aside>
      {overview ? <section className="counselor-student"><div className="counselor-student-heading"><div><span>{overview.student.batch} · {overview.student.department}</span><h2>{overview.student.full_name}</h2></div><span className="role-chip">{overview.profile.profile_completeness ?? 0}% profile</span></div><div className="counselor-metrics"><div><span>CGPA</span><strong>{overview.profile.cgpa?.toFixed(2) ?? '—'}</strong></div><div><span>SEMESTER</span><strong>{overview.profile.current_semester ?? '—'}</strong></div><div><span>GAP COVERAGE</span><strong>{Math.round(overview.gap?.coverage_pct ?? 0)}%</strong></div><div><span>ALIGNMENT</span><strong>{Math.round(alignment?.alignment_score ?? 0)}%</strong></div></div>
        {alignment?.data_stale && <p className="quality-banner warning-banner">Enrollment data is older than 30 days.</p>}
          <div className="counselor-columns"><section><h3>Current direction</h3>{overview.prediction?.top_paths?.slice(0, 3).map((item) => <div className="snapshot-row" key={item.career_id}><span>{item.career_id.replaceAll('_', ' ')}</span><strong>{Math.round(item.probability * 100)}%</strong></div>)}<h3>Enrollment alignment</h3>{alignment?.courses.map((course) => <div className="snapshot-row" key={course.course_code}><span>{course.course_title}</span><strong>{course.label}</strong></div>)}<h3>Risk flags</h3>{overview.risk_flags?.map((flag) => <div className="snapshot-row" key={flag.id}><span>{flag.types.join(', ')}</span><strong>{flag.severity}</strong></div>)}<div className="counselor-actions"><button className="button-secondary" onClick={() => void setFlag('high_skill_gap')}>Flag skill gap</button><button className="button-secondary" onClick={() => void setFlag('stale_profile')}>Flag stale profile</button></div><h3>Reports</h3><button className="button-secondary" onClick={() => void downloadReport()}><Download size={15} /> Student progress CSV</button>{reportState && <p className="section-caption">Report {reportState}{reportId && <button className="text-link" onClick={() => void fetchReport(reportId)}>Download</button>}</p>}</section>
            <section><h3>Recommendations</h3>{overview.recommendations?.items?.map((item) => <div className="counselor-recommendation" key={item.course_id}><div><strong>{item.title}</strong><span>{Math.round(item.score * 100)} relevance</span></div><button className="icon-button approve" aria-label={`Approve ${item.title}`} title="Approve" onClick={() => void override(item, 'approve')}><Check size={16} /></button><button className="icon-button danger" aria-label={`Reject ${item.title}`} title="Reject" onClick={() => void override(item, 'reject')}><X size={16} /></button></div>)}<h3>Session notes</h3><label className="student-textarea">Add a note<textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} /></label><div className="note-actions"><select value={visibility} onChange={(event) => setVisibility(event.target.value as 'counselor_only' | 'shared')}><option value="counselor_only">Counselor only</option><option value="shared">Shared with student</option></select><button className="button-primary compact" onClick={() => void addNote()} disabled={!note.trim()}>Save note</button></div>{overview.notes?.map((item) => <article className="counselor-note" key={item.id}><p>{item.body}</p><span>{item.visibility.replace('_', ' ')} · {new Date(item.created_at).toLocaleDateString()}</span></article>)}</section></div>
      </section> : <div className="market-empty"><strong>Select an assigned student</strong><span>Student records are limited to your assignment scope.</span></div>}
    </div></div><footer className="global-footer">NexCareer provides guidance; it does not guarantee job placement or replace human counselors.</footer></main>;
}