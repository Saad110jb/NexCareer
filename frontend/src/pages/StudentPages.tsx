import { useEffect, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowRight, BookOpen, BrainCircuit, FileUp, LogOut, Plus, Sparkles, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client';
import { useAuthStore } from '../store/authStore';

type CourseRow = {
  course_code: string;
  course_title: string;
  grade: string;
  grade_points: number;
  semester: number;
  credit_hours: number;
  skill_ids: string[];
};
type StudentProfile = {
  cgpa: number | null;
  current_semester: number | null;
  completed_courses: CourseRow[];
  interest_tags: Interest[];
  verified_skills: { skill_id: string; score: number; confidence: number; attempts: number; source: 'assessment' | 'course' | 'self' }[];
  self_reported_skills: string[];
  profile_completeness: number;
};
type Domain = { id: string; name: string; slug: string; tags: string[] };
type Interest = { domain_id: string; domain?: string; tag: string; confidence: number; keywords?: string[]; source: 'nlp' | 'manual' };
type Prediction = {
  id?: string;
  model_version: string;
  stale?: boolean;
  data_quality_flag?: string;
  top_paths: { career_id: string; probability: number; calibrated_confidence: number; shap_top_features: { name: string; contribution: number }[] }[];
};

export function StudentDashboardPage() {
  const user = useAuthStore((state) => state.user);
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [prediction, setPrediction] = useState<Prediction | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    Promise.all([
      api.get('/profile/me').then(({ data }) => setProfile(data)).catch(() => undefined),
      api.get('/predictions/current').then(({ data }) => setPrediction(data)).catch(() => undefined),
    ]).finally(() => setLoading(false));
  }, []);
  if (!user) return <Navigate to="/login" replace />;
  const primary = prediction?.top_paths?.[0];

  return <StudentShell active="dashboard">
    <div className="student-heading"><div><p className="eyebrow">YOUR CAREER ROADMAP</p><h1>Good to see you, {user.full_name.split(' ')[0]}</h1><p>Academic progress, career direction, and your next step.</p></div><div className="market-heading-actions"><Link className="text-link" to="/market">Market intelligence <ArrowRight size={14} /></Link>{primary && <Link className="text-link" to={`/skill-gap/${primary.career_id.replaceAll('_', '-')}`}>Skill gap <ArrowRight size={14} /></Link>}<Link className="text-link" to="/recommendations">Recommendations <ArrowRight size={14} /></Link><Link className="button-primary" to="/career">View career paths <ArrowRight size={16} /></Link></div></div>
    {prediction?.data_quality_flag === 'based_on_limited_data' && <div className="quality-banner"><Sparkles size={16} /><span>Your career estimate is based on limited synthetic training data. Treat it as a starting point for exploration.</span></div>}
    {loading ? <div className="student-loading" aria-label="Loading student dashboard" /> : <div className="student-grid">
      <section className="student-section career-summary"><div className="section-kicker"><BrainCircuit size={16} /> CURRENT DIRECTION</div>{primary ? <><p className="career-name">{formatCareer(primary.career_id)}</p><div className="confidence-row"><span>{Math.round(primary.calibrated_confidence * 100)}% confidence</span><span>Model {prediction.model_version}</span></div><div className="confidence-meter"><span style={{ width: `${Math.round(primary.calibrated_confidence * 100)}%` }} /></div><Link className="text-link" to="/career">Explore all paths <ArrowRight size={14} /></Link></> : <><p className="section-empty">Your first career prediction is ready when your profile is at least 60% complete.</p><Link className="text-link" to="/profile">Complete your profile <ArrowRight size={14} /></Link></>}</section>
      <section className="student-section"><div className="section-kicker"><BookOpen size={16} /> PROFILE COMPLETION</div><div className="completion-value">{Number(profile?.profile_completeness ?? 0)}<small>%</small></div><div className="confidence-meter"><span style={{ width: `${Number(profile?.profile_completeness ?? 0)}%` }} /></div><p className="section-caption">A more complete academic history improves your career guidance.</p><Link className="text-link" to="/profile">Update profile <ArrowRight size={14} /></Link></section>
      <section className="student-section next-actions"><div className="section-kicker"><Sparkles size={16} /> NEXT STEPS</div><Link className="action-row" to="/profile"><span>Review academic profile</span><ArrowRight size={15} /></Link><Link className="action-row" to="/interests"><span>Confirm interest areas</span><ArrowRight size={15} /></Link><Link className="action-row" to="/career"><span>Compare career paths</span><ArrowRight size={15} /></Link></section>
      <section className="student-section"><div className="section-kicker"><BookOpen size={16} /> ACADEMIC SNAPSHOT</div><div className="snapshot-row"><span>Current CGPA</span><strong>{profile?.cgpa == null ? 'Not set' : Number(profile.cgpa).toFixed(2)}</strong></div><div className="snapshot-row"><span>Semester</span><strong>{profile?.current_semester == null ? 'Not set' : String(profile.current_semester)}</strong></div><div className="snapshot-row"><span>Courses recorded</span><strong>{Array.isArray(profile?.completed_courses) ? profile.completed_courses.length : 0}</strong></div></section>
    </div>}
  </StudentShell>;
}

export function StudentProfilePage() {
  const user = useAuthStore((state) => state.user);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [newCourse, setNewCourse] = useState({ course_code: '', course_title: '', grade: 'A', grade_points: 4, semester: 1, credit_hours: 3 });
  const [busy, setBusy] = useState(false);
  const [taskId, setTaskId] = useState('');
  const [taskStatus, setTaskStatus] = useState('');
  const [parsedCourses, setParsedCourses] = useState<CourseRow[] | null>(null);
  const [parsedCgpa, setParsedCgpa] = useState<number | null>(null);
  const [form, setForm] = useState({ cgpa: '', current_semester: '', interests_text: '', career_goals_text: '' });

  useEffect(() => {
    api.get('/profile/me').then(({ data }) => {
      setProfile(data);
      setCourses(data.completed_courses ?? []);
      setForm({ cgpa: data.cgpa?.toString() ?? '', current_semester: data.current_semester?.toString() ?? '', interests_text: data.interests_text ?? '', career_goals_text: data.career_goals_text ?? '' });
    }).catch(() => toast.error('Profile could not be loaded.'));
  }, []);
  useEffect(() => {
    if (!taskId) return undefined;
    let timer: number | undefined;
    let finished = false;
    const poll = async () => {
      try {
        const { data } = await api.get(`/tasks/${taskId}`);
        setTaskStatus(data.status);
        if (data.status === 'success' && data.result) {
          setParsedCourses(data.result.completed_courses ?? []);
          setParsedCgpa(data.result.cgpa ?? null);
        }
        if (data.status === 'failure') toast.error('Transcript parsing failed. Try a clearer PDF.');
        if (['success', 'failure', 'revoked'].includes(data.status)) {
          finished = true;
          if (timer) window.clearInterval(timer);
        }
      } catch { setTaskStatus('unavailable'); }
    };
    void poll();
    timer = window.setInterval(() => void poll(), 3000);
    if (finished) window.clearInterval(timer);
    return () => window.clearInterval(timer);
  }, [taskId]);
  if (!user) return <Navigate to="/login" replace />;

  async function save() {
    setBusy(true);
    try {
      const { data } = await api.put('/profile/me', {
        cgpa: form.cgpa === '' ? null : Number(form.cgpa),
        current_semester: form.current_semester === '' ? null : Number(form.current_semester),
        completed_courses: courses,
        interests_text: form.interests_text,
        interest_tags: profile?.interest_tags ?? [],
        career_goals_text: form.career_goals_text,
        verified_skills: profile?.verified_skills ?? [],
        self_reported_skills: profile?.self_reported_skills ?? [],
      });
      setProfile(data);
      toast.success('Academic profile saved.');
    } catch { toast.error('Profile could not be saved. Check CGPA, semester, and course values.'); }
    finally { setBusy(false); }
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const body = new FormData();
    body.append('file', file);
    try {
      const { data } = await api.post('/profile/me/transcript', body, { headers: { 'Content-Type': 'multipart/form-data' } });
      setTaskId(data.task_id);
      setTaskStatus(data.status);
      setParsedCourses(null);
      toast.success('Transcript uploaded. Parsing has started.');
    } catch { toast.error('Transcript must be a valid PDF smaller than 10 MB.'); }
    finally { event.target.value = ''; }
  }

  function addCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCourses([...courses, { ...newCourse, course_code: newCourse.course_code.toUpperCase(), skill_ids: [] }]);
    setNewCourse({ course_code: '', course_title: '', grade: 'A', grade_points: 4, semester: 1, credit_hours: 3 });
  }

  async function confirmParsed() {
    if (!taskId || !parsedCourses) return;
    try {
      const { data } = await api.post('/profile/me/transcript/confirm', { task_id: taskId, completed_courses: parsedCourses, cgpa: parsedCgpa });
      setProfile(data);
      setCourses(data.completed_courses);
      setParsedCourses(null);
      toast.success('Parsed courses confirmed and saved.');
    } catch { toast.error('Parsed courses could not be confirmed. Review the course rows.'); }
  }

  return <StudentShell active="profile"><div className="student-heading"><div><p className="eyebrow">ACADEMIC RECORD</p><h1>Your profile</h1><p>Keep your coursework and goals current.</p></div><span className="role-chip">{profile?.profile_completeness ?? 0}% complete</span></div>
    <div className="student-workspace"><div className="student-form"><section className="student-section"><h2>Academic details</h2><div className="student-form-grid"><label>CGPA (0–4)<input type="number" min="0" max="4" step="0.01" value={form.cgpa} onChange={(event) => setForm({ ...form, cgpa: event.target.value })} /></label><label>Current semester (1–8)<input type="number" min="1" max="8" value={form.current_semester} onChange={(event) => setForm({ ...form, current_semester: event.target.value })} /></label></div></section>
      <section className="student-section"><div className="section-heading"><div><h2>Completed courses</h2><p>{courses.length} records</p></div><label className="button-secondary file-button"><FileUp size={15} /> Parse transcript<input type="file" accept="application/pdf,.pdf" onChange={(event) => void upload(event)} /></label></div>
        {taskId && <p className="task-state" role="status">Transcript task: {taskStatus || 'queued'} {parsedCourses ? `${parsedCourses.length} parsed course rows ready for review.` : ''}</p>}
        {parsedCourses && <div className="parsed-review"><strong>Confirm parsed transcript</strong><p>{parsedCgpa == null ? 'No CGPA was found.' : `Detected CGPA ${parsedCgpa.toFixed(2)}.`} Review the rows before saving.</p>{parsedCourses.map((course, index) => <div className="snapshot-row" key={`${course.course_code}-${index}`}><span>{course.course_code} · {course.course_title}</span><strong>{course.grade}</strong></div>)}<button type="button" className="button-primary compact" onClick={() => void confirmParsed()}>Confirm parsed rows</button></div>}
        <div className="table-wrap"><table><thead><tr><th>Code</th><th>Course</th><th>Grade</th><th>Semester</th><th /></tr></thead><tbody>{courses.map((course, index) => <tr key={`${course.course_code}-${index}`}><td>{course.course_code}</td><td>{course.course_title}</td><td>{course.grade}</td><td>{course.semester}</td><td><button type="button" className="icon-button danger" aria-label={`Remove ${course.course_code}`} onClick={() => setCourses(courses.filter((_, row) => row !== index))}><Trash2 size={15} /></button></td></tr>)}{courses.length === 0 && <tr><td className="empty-cell" colSpan={5}>No completed courses entered yet.</td></tr>}</tbody></table></div>
        <form className="course-entry" onSubmit={addCourse}><input aria-label="Course code" placeholder="CS-101" required value={newCourse.course_code} onChange={(event) => setNewCourse({ ...newCourse, course_code: event.target.value })} /><input aria-label="Course title" placeholder="Course title" required value={newCourse.course_title} onChange={(event) => setNewCourse({ ...newCourse, course_title: event.target.value })} /><input aria-label="Grade points" type="number" min="0" max="4" step="0.1" value={newCourse.grade_points} onChange={(event) => setNewCourse({ ...newCourse, grade_points: Number(event.target.value) })} /><input aria-label="Semester" type="number" min="1" max="8" value={newCourse.semester} onChange={(event) => setNewCourse({ ...newCourse, semester: Number(event.target.value) })} /><button className="button-secondary"><Plus size={15} /> Add row</button></form>
      </section>
      <section className="student-section"><h2>Interests &amp; career goals</h2><label className="student-textarea">Interests<textarea rows={3} maxLength={5000} value={form.interests_text} onChange={(event) => setForm({ ...form, interests_text: event.target.value })} /></label><label className="student-textarea">Career goals<textarea rows={3} maxLength={5000} value={form.career_goals_text} onChange={(event) => setForm({ ...form, career_goals_text: event.target.value })} /></label><button type="button" className="button-primary" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save profile'}</button></section></div>
      <aside className="student-aside"><div className="section-kicker"><BookOpen size={15} /> PROFILE STRENGTH</div><div className="completion-value">{profile?.profile_completeness ?? 0}<small>%</small></div><div className="confidence-meter"><span style={{ width: `${profile?.profile_completeness ?? 0}%` }} /></div><p className="section-caption">Predictions become available at 60% completeness.</p><Link className="text-link" to="/interests">Confirm interest areas <ArrowRight size={14} /></Link></aside></div>
  </StudentShell>;
}

export function StudentInterestsPage() {
  const user = useAuthStore((state) => state.user);
  const [domains, setDomains] = useState<Domain[]>([]);
  const [text, setText] = useState('');
  const [suggestions, setSuggestions] = useState<Interest[]>([]);
  const [selected, setSelected] = useState<Interest[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get('/domains?page=1&page_size=100').then(({ data }) => setDomains(data.items)).catch(() => toast.error('Interest domains could not be loaded.')); }, []);
  if (!user) return <Navigate to="/login" replace />;

  async function extract(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post('/interests/extract', { text });
      setSuggestions(data.suggested_tags ?? []);
      if (data.needs_more_detail) toast('Add a little more detail or choose a domain manually.');
    } catch { toast.error('Interest suggestions are unavailable. Choose domains manually.'); }
    finally { setBusy(false); }
  }

  function toggle(item: Interest) {
    setSelected((current) => current.some((entry) => entry.tag === item.tag && entry.domain_id === item.domain_id)
      ? current.filter((entry) => !(entry.tag === item.tag && entry.domain_id === item.domain_id))
      : [...current, item]);
  }

  async function save() {
    try {
      await api.put('/interests/me', { interests_text: text, interest_tags: selected.map(({ domain_id, tag, confidence }) => ({ domain_id, tag, confidence, source: 'manual' })) });
      toast.success('Interest areas saved.');
    } catch { toast.error('Interest areas could not be saved.'); }
  }

  const options = suggestions.length ? suggestions : domains.flatMap((domain) => domain.tags.map((tag) => ({ domain_id: domain.id, domain: domain.name, tag, confidence: 0.5, source: 'manual' as const })));
  return <StudentShell active="interests"><div className="student-heading"><div><p className="eyebrow">DIRECTION &amp; MOTIVATION</p><h1>What interests you?</h1><p>Explore themes that can shape your career matches.</p></div></div><div className="student-workspace"><section className="student-section interest-editor"><form className="student-form" onSubmit={extract}><label className="student-textarea">Describe the work or topics you enjoy<textarea rows={5} maxLength={5000} value={text} onChange={(event) => setText(event.target.value)} placeholder="For example, I enjoy finding patterns in information, building useful tools, and explaining technical ideas." required /></label><button className="button-primary" disabled={busy}><Sparkles size={15} /> {busy ? 'Finding matches…' : 'Suggest interest areas'}</button></form><div className="chip-heading"><h2>{suggestions.length ? 'Suggested areas' : 'Choose from available domains'}</h2><span>{selected.length} selected</span></div><div className="interest-chips">{options.map((item) => { const active = selected.some((entry) => entry.tag === item.tag && entry.domain_id === item.domain_id); return <button type="button" key={`${item.domain_id}-${item.tag}`} className={`interest-chip ${active ? 'selected' : ''}`} aria-pressed={active} onClick={() => toggle(item)}><span>{item.domain ?? domains.find((domain) => domain.id === item.domain_id)?.name ?? 'Domain'}</span><strong>{item.tag}</strong></button>; })}</div><button className="button-primary" disabled={!selected.length} onClick={() => void save()}>Confirm selected areas</button></section><aside className="student-aside"><div className="section-kicker"><Sparkles size={15} /> YOUR SELECTION</div><p className="section-caption">Confirmed interests become part of your career profile. You can change these choices later.</p>{selected.map((item) => <div className="snapshot-row" key={`${item.domain_id}-${item.tag}`}><span>{item.tag}</span><button className="icon-button danger" aria-label={`Remove ${item.tag}`} onClick={() => toggle(item)}><Trash2 size={14} /></button></div>)}</aside></div></StudentShell>;
}

export function StudentCareerPage() {
  const user = useAuthStore((state) => state.user);
  const [prediction, setPrediction] = useState<Prediction | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  async function load() {
    try { const { data } = await api.get('/predictions/current'); setPrediction(data); }
    catch { setPrediction(null); }
  }
  useEffect(() => { void load(); }, []);
  if (!user) return <Navigate to="/login" replace />;

  async function run() {
    setLoading(true);
    setMessage('');
    try { const { data } = await api.post('/predictions/run'); setPrediction(data); }
    catch (error) {
      const code = (error as { response?: { data?: { error?: { code?: string; details?: { missing_fields?: string[] } } } } }).response?.data?.error;
      setMessage(code?.code === 'PROFILE_INCOMPLETE' ? `Complete these profile fields first: ${(code.details?.missing_fields ?? []).join(', ')}.` : 'Career predictions are temporarily unavailable.');
    } finally { setLoading(false); }
  }

  return <StudentShell active="career"><div className="student-heading"><div><p className="eyebrow">CAREER MATCHES</p><h1>Possible career paths</h1><p>Compare your strongest matches and what contributed to each one.</p></div><button className="button-primary" onClick={() => void run()} disabled={loading}><BrainCircuit size={16} /> {loading ? 'Updating…' : 'Run prediction'}</button></div>{prediction?.data_quality_flag === 'based_on_limited_data' && <div className="quality-banner"><Sparkles size={16} /><span>Based on limited synthetic training data. Career matches are exploratory guidance, not a guarantee.</span></div>}{message && <div className="quality-banner warning-banner">{message}</div>}{prediction?.stale && <div className="quality-banner warning-banner">Showing your previous prediction while the AI service is unavailable.</div>}{prediction ? <div className="career-results">{prediction.top_paths.map((career, index) => <article className={`career-result ${index === 0 ? 'primary-result' : ''}`} key={career.career_id}><div className="career-rank">0{index + 1}</div><div className="career-result-main"><div className="career-result-heading"><div><span className="eyebrow">{index === 0 ? 'STRONGEST MATCH' : 'ALTERNATIVE PATH'}</span><h2>{formatCareer(career.career_id)}</h2></div><strong className="career-probability">{Math.round(career.probability * 100)}<small>%</small></strong></div><div className="confidence-meter"><span style={{ width: `${Math.round(career.probability * 100)}%` }} /></div><p className="section-caption">Calibrated confidence {Math.round(career.calibrated_confidence * 100)}%</p><div className="explanation-list"><h3>Features influencing this match</h3>{career.shap_top_features.map((feature) => <div className="explanation-row" key={feature.name}><span>{humanize(feature.name)}</span><i><b style={{ width: `${Math.min(100, Math.max(4, Math.abs(feature.contribution) * 100))}%` }} /></i><strong>{feature.contribution >= 0 ? '+' : '−'}{Math.abs(feature.contribution).toFixed(2)}</strong></div>)}</div></div></article>)}</div> : <section className="student-section empty-career"><BrainCircuit size={22} /><h2>No prediction yet</h2><p>Complete your academic profile and confirm interests, then run a prediction.</p><Link className="button-secondary" to="/profile">Review profile <ArrowRight size={15} /></Link></section>}</StudentShell>;
}

type MarketSkill = { skill_id: string; name: string; posting_count: number };
type MarketSnapshot = {
  generated_at?: string;
  posting_count: number;
  per_career: Record<string, { skill_id: string; demand_freq: number; trend_delta_30d: number }[]>;
  salary_stats_per_career: Record<string, { min: number | null; median: number | null; max: number | null }>;
};

export function StudentMarketPage() {
  const user = useAuthStore((state) => state.user);
  const [snapshot, setSnapshot] = useState<MarketSnapshot | null>(null);
  const [skills, setSkills] = useState<MarketSkill[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => {
    Promise.all([
      api.get('/market/snapshots/latest').then(({ data }) => setSnapshot(data.snapshot ?? data)),
      api.get('/market/skills/top?limit=12').then(({ data }) => setSkills(data.items ?? [])),
    ]).catch(() => setError(true)).finally(() => setLoading(false));
  }, []);
  if (!user) return <Navigate to="/login" replace />;
  const careers = Object.entries(snapshot?.per_career ?? {});
  return <StudentShell active="market"><div className="student-heading"><div><p className="eyebrow">LABOUR MARKET</p><h1>Market intelligence</h1><p>Recent job demand and salary ranges from configured sources.</p></div><span className="role-chip">{snapshot?.posting_count ?? 0} postings</span></div>
    {loading ? <div className="student-loading" aria-label="Loading market data" /> : error ? <div className="market-empty" role="alert">Market data is temporarily unavailable.</div> : !snapshot || !snapshot.posting_count ? <div className="market-empty"><strong>No market snapshot yet</strong><span>New data appears after the scraper completes its first source run.</span></div> : <div className="market-layout">
      <section className="student-section market-demand"><div className="section-heading"><div><h2>In-demand skills</h2><p>Ranked by posting frequency</p></div><span className="market-date">Updated {snapshot.generated_at ? new Date(snapshot.generated_at).toLocaleDateString() : 'recently'}</span></div>
        {skills.length ? <ol className="market-skill-list">{skills.map((skill, index) => <li key={skill.skill_id}><span className="market-rank">{String(index + 1).padStart(2, '0')}</span><span className="market-skill-name">{skill.name}</span><span className="market-count">{skill.posting_count} posts</span><span className="market-bar"><i style={{ width: `${Math.max(5, skill.posting_count / Math.max(1, skills[0]?.posting_count ?? 1) * 100)}%` }} /></span></li>)}</ol> : <p className="section-empty">No skill extractions are available yet.</p>}
      </section>
      <section className="student-section market-careers"><div className="section-heading"><div><h2>Career demand</h2><p>Skill coverage by normalized career</p></div></div>
        {careers.length ? <div className="market-career-list">{careers.map(([careerId, items]) => { const salary = snapshot.salary_stats_per_career[careerId]; return <article key={careerId}><div><strong>{formatCareer(careerId)}</strong><span>{items.length} skills identified</span></div><div className="salary-range"><span>Monthly PKR</span><strong>{salary?.median ? `${Math.round(salary.min ?? salary.median).toLocaleString()} - ${Math.round(salary.max ?? salary.median).toLocaleString()}` : 'Not reported'}</strong></div></article>; })}</div> : <p className="section-empty">Career-level demand will appear when postings match the career taxonomy.</p>}
      </section>
    </div>}
  </StudentShell>;
}

type GapReport = {
  id: string;
  career_id: string;
  required: { skill_id: string; required_level: number; student_level: number; gap: number; priority: number; evidence: string }[];
  coverage_pct: number;
  confidence_note: string;
  market_data_stale: boolean;
};

export function StudentSkillGapPage() {
  const { careerId = '' } = useParams();
  const user = useAuthStore((state) => state.user);
  const [report, setReport] = useState<GapReport | null>(null);
  const [skills, setSkills] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    Promise.all([
      api.get('/skills?page=1&page_size=100').then(({ data }) => setSkills(Object.fromEntries(data.items.map((item: { id: string; name: string }) => [item.id, item.name])))).catch(() => undefined),
      api.get(`/skill-gap/current?career_id=${encodeURIComponent(careerId)}`).then(({ data }) => setReport(data)).catch(() => undefined),
    ]).finally(() => setLoading(false));
  }, [careerId]);
  if (!user) return <Navigate to="/login" replace />;

  async function runGap() {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/skill-gap/run', { career_id: careerId });
      setReport(data);
    } catch { setError('Skill-gap analysis could not be completed.'); }
    finally { setBusy(false); }
  }

  async function generateRecommendations() {
    if (!report) return;
    setBusy(true);
    try {
      await api.post('/recommendations/generate', { gap_report_id: report.id });
      window.location.assign('/recommendations');
    } catch { setError('Recommendations could not be generated.'); }
    finally { setBusy(false); }
  }

  return <StudentShell active="career"><div className="student-heading"><div><p className="eyebrow">SKILL GAP</p><h1>{formatCareer(careerId)}</h1><p>Compare your evidence-backed skill levels with this career's requirements.</p></div><button className="button-primary" disabled={busy} onClick={() => void runGap()}><Sparkles size={15} /> {busy ? 'Calculating…' : 'Refresh analysis'}</button></div>
    {error && <div className="quality-banner warning-banner" role="alert">{error}</div>}
    {report?.market_data_stale && <div className="quality-banner warning-banner">Market data is older than 14 days. This report uses the latest available snapshot while a targeted refresh is queued.</div>}
    {loading ? <div className="student-loading" aria-label="Loading skill gap" /> : report ? <div className="student-section gap-workspace"><div className="gap-summary"><div><span>SKILL COVERAGE</span><strong>{Math.round(report.coverage_pct)}<small>%</small></strong></div><div><span>EVIDENCE QUALITY</span><strong className="gap-confidence">{report.confidence_note === 'assessment_based' ? 'Assessment-based' : 'Course title only'}</strong></div><button className="button-primary" disabled={busy} onClick={() => void generateRecommendations()}>Find matching electives <ArrowRight size={15} /></button></div>
      <div className="table-wrap"><table><thead><tr><th>Skill</th><th>Current</th><th>Required</th><th>Gap</th><th>Priority</th><th>Evidence</th></tr></thead><tbody>{report.required.map((item) => <tr key={item.skill_id}><td>{skills[item.skill_id] ?? item.skill_id}</td><td>{Math.round(item.student_level)}%</td><td>{Math.round(item.required_level)}%</td><td><span className={item.gap > 0 ? 'gap-value' : 'gap-value met'}>{Math.round(item.gap)}%</span></td><td>{item.priority.toFixed(1)}</td><td>{item.evidence}</td></tr>)}</tbody></table></div>
    </div> : <div className="market-empty"><strong>No skill-gap report yet</strong><span>Calculate a report to see skill evidence and market-weighted priorities.</span><button className="button-primary compact" disabled={busy} onClick={() => void runGap()}>{busy ? 'Calculating…' : 'Calculate skill gap'}</button></div>}
  </StudentShell>;
}

type RecommendationItem = {
  course_id: string;
  code?: string;
  title: string;
  score: number;
  explanation?: { why_text?: string; matched_keywords?: string[] };
  availability_snapshot?: { status: string; seats_total: number; seats_taken: number };
  counselor_override?: string;
};

export function StudentRecommendationsPage() {
  const user = useAuthStore((state) => state.user);
  const [items, setItems] = useState<RecommendationItem[]>([]);
  const [fallback, setFallback] = useState('');
  const [alternatives, setAlternatives] = useState<Record<string, { items: { title: string; url: string; provider: string }[]; links: Record<string, string> }>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get('/recommendations/current').then(({ data }) => {
      setItems(data.effective_items ?? data.items ?? []);
      setFallback(data.fallback ?? '');
    }).catch(() => setError('No recommendations are available. Run a skill-gap analysis first.')).finally(() => setLoading(false));
  }, []);
  if (!user) return <Navigate to="/login" replace />;

  async function findAlternatives(courseId: string) {
    try {
      const { data } = await api.get(`/recommendations/electives/${courseId}/availability`);
      setAlternatives({ ...alternatives, [courseId]: { items: data.alternatives ?? [], links: data.fallback_search_urls ?? {} } });
    } catch { setError('External alternatives are temporarily unavailable.'); }
  }

  return <StudentShell active="career"><div className="student-heading"><div><p className="eyebrow">CURRICULUM MATCHES</p><h1>Recommended electives</h1><p>Courses ranked by skill coverage and curriculum relevance.</p></div><Link className="button-secondary" to="/career">Choose another career</Link></div>
    {fallback && <div className="quality-banner">Recommendations are using the {fallback.replaceAll('_', ' ')} fallback.</div>}{error && <div className="quality-banner warning-banner" role="status">{error}</div>}
    {loading ? <div className="student-loading" aria-label="Loading recommendations" /> : items.length ? <div className="recommendation-list">{items.map((item) => <article className="recommendation-row" key={item.course_id}><div className="recommendation-rank">{Math.round(item.score * 100)}</div><div className="recommendation-main"><div className="recommendation-title"><div><span>{item.code ?? 'ELECTIVE'}</span><h2>{item.title}</h2></div>{item.counselor_override && <span className="role-chip">{item.counselor_override === 'modify' ? 'Modified by counselor' : 'Approved by counselor'}</span>}</div><p>{item.explanation?.why_text ?? 'A relevant course for your current learning path.'}</p>{item.explanation?.matched_keywords?.length ? <div className="matched-skills">{item.explanation.matched_keywords.map((skill) => <span key={skill}>{skill}</span>)}</div> : null}<div className="recommendation-actions"><span className={`status-pill ${item.availability_snapshot?.status === 'offered' ? '' : 'revoked'}`}>{item.availability_snapshot?.status ?? 'Availability unknown'}</span>{item.availability_snapshot?.status !== 'offered' && <button className="button-secondary compact" onClick={() => void findAlternatives(item.course_id)}>External alternatives</button>}</div>{alternatives[item.course_id] && <div className="alternative-list">{alternatives[item.course_id]?.items.map((course) => <a key={`${course.provider}-${course.title}`} href={course.url} target="_blank" rel="noreferrer">{course.title} <span>{course.provider}</span></a>)}{Object.entries(alternatives[item.course_id]?.links ?? {}).map(([provider, url]) => <a key={provider} href={url} target="_blank" rel="noreferrer">Search {provider} <ArrowRight size={13} /></a>)}</div>}</div></article>)}</div> : <div className="market-empty"><strong>No current recommendations</strong><span>Generate a skill-gap report first, then rank suitable electives.</span><Link className="text-link" to="/career">View career paths <ArrowRight size={14} /></Link></div>}
  </StudentShell>;
}

type AvailableAssessment = { _id: { skill_id: string; type: 'mcq' | 'coding' }; count: number };
type AssessmentQuestion = { id: string; stem: string; type: 'mcq' | 'coding'; options?: string[]; coding?: { starter_code?: string; language?: string } };
type ActiveAssessment = { id: string; skill_id: string; type: 'mcq' | 'coding'; expires_at: string; questions: AssessmentQuestion[] };

export function StudentAssessmentsPage() {
  const user = useAuthStore((state) => state.user);
  const [available, setAvailable] = useState<AvailableAssessment[]>([]);
  const [skillId, setSkillId] = useState('');
  const [type, setType] = useState<'mcq' | 'coding'>('mcq');
  const [assessment, setAssessment] = useState<ActiveAssessment | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | number>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [history, setHistory] = useState<Record<string, unknown>[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    Promise.all([
      api.get('/assessments/available').then(({ data }) => {
        setAvailable(data.items ?? []);
        const first = data.items?.[0];
        if (first) { setSkillId(String(first._id.skill_id)); setType(first._id.type); }
      }),
      api.get('/assessments/history').then(({ data }) => setHistory(data.items ?? [])),
    ]).catch(() => setError('Assessments could not be loaded.'));
  }, []);
  useEffect(() => {
    if (!assessment || result) return undefined;
    const update = () => setSecondsLeft(Math.max(0, Math.floor((Date.parse(assessment.expires_at) - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [assessment, result]);
  if (!user) return <Navigate to="/login" replace />;

  async function start() {
    setBusy(true); setError(''); setResult(null); setAnswers({});
    try {
      const { data } = await api.post('/assessments/start', { skill_id: skillId, type });
      setAssessment(data);
    } catch { setError('An assessment cannot start yet. Review any previous feedback or try again later.'); }
    finally { setBusy(false); }
  }

  async function saveAnswer(questionId: string, answer: string | number) {
    if (!assessment) return;
    const updated = { ...answers, [questionId]: answer };
    setAnswers(updated);
    try { await api.post(`/assessments/${assessment.id}/answer`, { question_id: questionId, answer }); }
    catch { setError('An answer could not be autosaved. Submit again before the timer expires.'); }
  }

  async function submit() {
    if (!assessment) return;
    setBusy(true); setError('');
    try {
      const { data } = await api.post(`/assessments/${assessment.id}/submit`, { answers: Object.entries(answers).map(([question_id, answer]) => ({ question_id, answer })) });
      setResult(data);
      if (data.status === 'graded') {
        setHistory([{ id: assessment.id, skill_id: assessment.skill_id, score: data.score, status: data.status }, ...history]);
        setAssessment(null);
      }
    } catch { setError('Assessment submission failed. Your saved responses remain available.'); }
    finally { setBusy(false); }
  }

  const options = available.filter((item) => item._id.type === type);
  return <StudentShell active="assessments"><div className="student-heading"><div><p className="eyebrow">SKILL CHECK</p><h1>Assessments</h1><p>Practice a skill, review your result, and track attempts.</p></div></div>
    {error && <div className="quality-banner warning-banner" role="alert">{error}</div>}
    {!assessment ? <div className="assessment-start student-section"><div className="assessment-selectors"><label>Assessment type<select value={type} onChange={(event) => setType(event.target.value as 'mcq' | 'coding')}><option value="mcq">Multiple choice</option><option value="coding">Coding</option></select></label><label>Skill<select value={skillId} onChange={(event) => setSkillId(event.target.value)}>{options.map((item) => <option key={item._id.skill_id} value={item._id.skill_id}>{item._id.skill_id} · {item.count} questions</option>)}</select></label><button className="button-primary" disabled={busy || !skillId} onClick={() => void start()}>{busy ? 'Starting…' : 'Start assessment'}</button></div>
      {result && <div className="assessment-result"><strong>{String(result.score ?? 'Grading in progress')}% score</strong><span>{result.threshold_met ? 'Proficiency target met.' : 'Review feedback before retaking this skill.'}</span>{Array.isArray((result.feedback as { weak_topics?: string[] } | undefined)?.weak_topics) && <p>Review: {((result.feedback as { weak_topics: string[] }).weak_topics).join(', ')}</p>}</div>}
      {history.length > 0 && <div className="assessment-history"><h2>Recent attempts</h2>{history.slice(0, 8).map((item, index) => <div className="snapshot-row" key={String(item.id ?? index)}><span>{String(item.skill_id ?? 'Assessment')}</span><strong>{item.score == null ? String(item.status ?? 'in progress') : `${item.score}%`}</strong></div>)}</div>}
    </div> : <section className="student-section assessment-session"><div className="assessment-toolbar"><strong>{assessment.type === 'mcq' ? 'Multiple choice' : 'Coding'} assessment</strong><span className={secondsLeft < 60 ? 'timer-critical' : ''}>{Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}</span></div>
      {assessment.questions.map((question, index) => <article className="assessment-question" key={question.id}><h2><span>{String(index + 1).padStart(2, '0')}</span>{question.stem}</h2>{question.type === 'mcq' ? <div className="assessment-options">{question.options?.map((option, optionIndex) => <label key={optionIndex}><input type="radio" name={question.id} checked={answers[question.id] === optionIndex} onChange={() => void saveAnswer(question.id, optionIndex)} />{option}</label>)}</div> : <label className="student-textarea">{question.coding?.language ?? 'python'} source<textarea rows={12} spellCheck={false} value={String(answers[question.id] ?? question.coding?.starter_code ?? '')} onChange={(event) => void saveAnswer(question.id, event.target.value)} /></label>}</article>)}
      <div className="assessment-submit"><button className="button-secondary" onClick={() => setAssessment(null)}>Save and leave</button><button className="button-primary" disabled={busy || secondsLeft === 0} onClick={() => void submit()}>{busy ? 'Submitting…' : 'Submit answers'}</button></div>
    </section>}
  </StudentShell>;
}

function StudentShell({ active, children }: { active: string; children: ReactNode }) {
  const user = useAuthStore((state) => state.user);
  const clearSession = useAuthStore((state) => state.clearSession);
  async function signOut() { await api.post('/auth/logout').catch(() => undefined); clearSession(); }
  return <main className="student-shell"><header className="student-header"><Link to="/dashboard" className="brand-lockup"><span className="brand-mark">N</span><span>NexCareer</span></Link><nav className="student-nav" aria-label="Student navigation"><Link className={active === 'dashboard' ? 'active' : ''} to="/dashboard">Overview</Link><Link className={active === 'profile' ? 'active' : ''} to="/profile">Profile</Link><Link className={active === 'interests' ? 'active' : ''} to="/interests">Interests</Link><Link className={active === 'career' ? 'active' : ''} to="/career">Career paths</Link></nav><div className="student-user"><span>{user?.full_name}</span><button className="icon-button" onClick={() => void signOut()} aria-label="Sign out" title="Sign out"><LogOut size={17} /></button></div></header><section className="student-content">{children}</section><footer className="global-footer">NexCareer provides guidance; it does not guarantee job placement or replace human counselors.</footer></main>;
}

function formatCareer(value: string) { return value.split(/[_-]+/).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' '); }
function humanize(value: string) { return value.replace(/^(domain_gpa_|course_count_|interest_|skill_)/, '').split(/[_-]+/).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' '); }