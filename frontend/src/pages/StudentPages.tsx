import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, BrainCircuit, Calendar, Check, CheckSquare, Clock, Compass, Cpu, FileUp, GitBranch, ListTodo, MapPin, Plus, RefreshCw, SlidersHorizontal, Trash2, UserCheck, Video, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client';
import { useAuthStore } from '../store/authStore';
import { StudentShell } from '../components/StudentShell';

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
type CounselorInfo = {
  id: string;
  full_name: string;
  email: string;
  department: string;
  office_location?: string;
  office_hours?: string;
  meeting_link?: string;
};

function useAnimatedNumber(target: number, duration = 600, decimals = 0): string {
  const [display, setDisplay] = useState(target);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') {
      setDisplay(target);
      return;
    }
    let rafId = 0;
    const start = performance.now();
    const from = 0;
    const step = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / duration);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(from + (target - from) * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, duration]);
  return decimals > 0 ? display.toFixed(decimals) : String(Math.round(display));
}

const DEFAULT_NEXT_STEPS = [
  { id: 'profile', label: 'Review academic profile', to: '/profile' },
  { id: 'interests', label: 'Confirm interest areas', to: '/interests' },
  { id: 'career', label: 'Compare career paths', to: '/career' },
  { id: 'electives', label: 'Review recommended electives', to: '/recommendations' },
];

export function StudentDashboardPage() {
  const user = useAuthStore((state) => state.user);
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [prediction, setPrediction] = useState<Prediction | null>(null);
  const [counselor, setCounselor] = useState<CounselorInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [doneSteps, setDoneSteps] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = window.localStorage.getItem('nexcareer_next_steps_done');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    Promise.all([
      api.get('/profile/me').then(({ data }) => setProfile(data)).catch(() => undefined),
      api.get('/predictions/current').then(({ data }) => setPrediction(data)).catch(() => undefined),
      api.get('/counselor/my-counselor').then(({ data }) => { if (data.assigned && data.counselor) setCounselor(data.counselor); }).catch(() => undefined),
    ]).finally(() => setLoading(false));
  }, []);

  const primary = prediction?.top_paths?.[0];
  const confidenceTarget = primary ? Math.round(primary.calibrated_confidence * 100) : 0;
  const completenessTarget = Number(profile?.profile_completeness ?? 0);
  const cgpaTarget = profile?.cgpa == null ? 0 : Number(profile.cgpa);

  const animatedConfidence = useAnimatedNumber(confidenceTarget, 600, 0);
  const animatedCompleteness = useAnimatedNumber(completenessTarget, 600, 0);
  const animatedCgpa = useAnimatedNumber(cgpaTarget, 600, 2);

  if (!user) return <Navigate to="/login" replace />;

  function toggleStep(id: string) {
    setDoneSteps((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('nexcareer_next_steps_done', JSON.stringify(next));
      }
      return next;
    });
  }

  const orderedSteps = [
    ...DEFAULT_NEXT_STEPS.filter((s) => !doneSteps.includes(s.id)),
    ...DEFAULT_NEXT_STEPS.filter((s) => doneSteps.includes(s.id)),
  ];

  const segments = [
    { label: 'Transcript', filled: completenessTarget >= 25 },
    { label: 'Skills', filled: completenessTarget >= 50 },
    { label: 'Interests', filled: completenessTarget >= 75 },
    { label: 'Assessments', filled: completenessTarget >= 95 },
  ];

  return <StudentShell active="dashboard">
    <div className="student-heading">
      <div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem' }}>
          <h1>Good to see you, {user.full_name.split(' ')[0]}</h1>
          {prediction?.data_quality_flag === 'based_on_limited_data' && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E6EC] dark:border-[#1E293B] bg-white dark:bg-[#111722] px-2.5 py-0.5 text-[0.72rem] font-medium text-[#52606D] dark:text-[#94A3B8]">
              <Cpu size={12} strokeWidth={1.75} className="text-[#4CB034]" />
              Based on limited synthetic training data · Exploratory guidance
            </span>
          )}
        </div>
        <p className="tabular-nums">
          {user.department || 'BS Computer Science'}{user.batch ? ` · Batch ${user.batch}` : ''} · Academic degree audit &amp; career roadmap
        </p>
      </div>
      <div className="market-heading-actions">
        <Link className="text-link" to="/market">Market intelligence <ArrowRight size={14} /></Link>
        {primary && <Link className="text-link" to={`/skill-gap/${primary.career_id.replaceAll('_', '-')}`}>Skill gap <ArrowRight size={14} /></Link>}
        <Link className="text-link" to="/recommendations">Electives <ArrowRight size={14} /></Link>
        <Link className="button-primary" to="/career">View career paths <ArrowRight size={16} /></Link>
      </div>
    </div>
    {loading ? (
      <div className="student-grid" aria-label="Loading student dashboard">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="student-section space-y-3">
            <div className="sp-skeleton h-3 w-28" />
            <div className="sp-skeleton h-7 w-48" />
            <div className="sp-skeleton h-2 w-full" />
            <div className="sp-skeleton h-4 w-32" />
          </div>
        ))}
      </div>
    ) : <div className="student-grid">
      <section className="student-section career-summary">
        <div className="section-kicker"><BrainCircuit size={16} /> CURRENT DIRECTION</div>
        {primary ? <>
          <p className="career-name">{formatCareer(primary.career_id)}</p>
          <div className="confidence-row">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#338221] dark:text-[#4CB034] tabular-nums">
              <span className="h-1.5 w-1.5 rounded-full bg-[#4CB034]" />
              {animatedConfidence}% confidence
            </span>
          </div>
          <div className="confidence-meter">
            <span style={{ width: `${confidenceTarget}%`, transition: 'width 600ms cubic-bezier(0.22, 1, 0.36, 1)' }} />
          </div>
          <Link className="text-link" to="/career">Explore all paths <ArrowRight size={14} /></Link>
        </> : <>
          <p className="section-empty">Your first career prediction is ready when your profile is at least 60% complete.</p>
          <Link className="text-link" to="/profile">Complete your profile <ArrowRight size={14} /></Link>
        </>}
      </section>
      <section className="student-section">
        <div className="section-kicker"><BookOpen size={16} /> PROFILE COMPLETION</div>
        <div className="completion-value tabular-nums">{animatedCompleteness}<small>%</small></div>
        {/* Segmented Profile Completion Bar */}
        <div className="grid grid-cols-4 gap-1.5 my-3" aria-label="Profile completion segments">
          {segments.map((seg, idx) => (
            <div key={seg.label} className="space-y-1">
              <div className="h-[6px] rounded-full bg-[#E2E6EC] dark:bg-[#1E293B] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#4CB034]"
                  style={{
                    width: seg.filled ? '100%' : '0%',
                    transition: `width 450ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 90}ms`,
                  }}
                />
              </div>
              <span className="block text-[0.65rem] text-[#829AB1] dark:text-[#64748B] truncate">
                {seg.label}
              </span>
            </div>
          ))}
        </div>
        <p className="section-caption">A more complete academic history improves your career guidance.</p>
        <Link className="text-link" to="/profile">Update profile <ArrowRight size={14} /></Link>
      </section>
      <section className="student-section">
        <div className="section-kicker"><UserCheck size={16} /> ASSIGNED COUNSELOR</div>
        {counselor ? <>
          <p className="career-name" style={{ fontSize: '1.15rem' }}>{counselor.full_name}</p>
          <p className="section-caption" style={{ marginBottom: '0.5rem' }}>{counselor.department} · {user.batch ? `Batch ${user.batch}` : 'Assigned'}</p>
          <div className="snapshot-row"><span>Email</span><strong>{counselor.email}</strong></div>
          <div className="snapshot-row"><span>Office</span><strong>{counselor.office_location || 'Advising Block'}</strong></div>
          <div className="snapshot-row"><span>Hours</span><strong style={{ fontSize: '0.8rem' }}>{counselor.office_hours || 'Mon–Fri 10am–4pm'}</strong></div>
          <div style={{ marginTop: '0.75rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Link className="button-primary compact" to="/counseling">Open workspace <ArrowRight size={14} /></Link>
            <a className="button-secondary compact" href={`mailto:${counselor.email}`}>Email counselor</a>
          </div>
        </> : <>
          <p className="section-empty">Counselor is assigned batch-wise ({user.batch ? `Batch ${user.batch}` : 'Standard'}).</p>
          <p className="section-caption">Check with the academic advising office if unassigned.</p>
        </>}
      </section>
      <section className="student-section next-actions">
        <div className="section-kicker"><CheckSquare size={16} strokeWidth={1.75} /> NEXT STEPS</div>
        <div className="space-y-2 mt-2">
          {orderedSteps.map((step) => {
            const isDone = doneSteps.includes(step.id);
            return (
              <div
                key={step.id}
                className="flex items-center justify-between gap-2 rounded-[8px] border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] px-3 py-2 transition-all duration-200"
              >
                <button
                  type="button"
                  onClick={() => toggleStep(step.id)}
                  aria-label={`Mark ${step.label} ${isDone ? 'pending' : 'complete'}`}
                  className="flex items-center gap-2.5 text-left border-0 bg-transparent p-0 cursor-pointer flex-1 min-w-0"
                >
                  <span
                    className={`h-[18px] w-[18px] rounded-[5px] border flex items-center justify-center shrink-0 transition-colors duration-150 ${
                      isDone
                        ? 'bg-[#4CB034] border-[#4CB034] text-white'
                        : 'bg-white dark:bg-[#111722] border-[#CBD2D9] dark:border-[#334155]'
                    }`}
                  >
                    {isDone && (
                      <svg width="12" height="12" viewBox="0 0 16 16" fill="none" className="sp-check-draw">
                        <path d="M3.5 8.5L6.5 11.5L12.5 4.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </span>
                  <span
                    className={`text-[0.875rem] font-medium truncate transition-colors duration-150 ${
                      isDone
                        ? 'line-through text-[#829AB1] dark:text-[#64748B]'
                        : 'text-[#0B1F33] dark:text-[#F1F5F9]'
                    }`}
                  >
                    {step.label}
                  </span>
                </button>
                <Link
                  to={step.to}
                  aria-label={step.label}
                  className="text-[#0F4C81] dark:text-[#60A5FA] hover:translate-x-0.5 transition-transform shrink-0"
                >
                  <ArrowRight size={15} />
                </Link>
              </div>
            );
          })}
        </div>
      </section>
      <section className="student-section">
        <div className="section-kicker"><BookOpen size={16} /> ACADEMIC SNAPSHOT</div>
        <div className="snapshot-row"><span>Current CGPA</span><strong className="tabular-nums">{profile?.cgpa == null ? 'Not set' : animatedCgpa}</strong></div>
        <div className="snapshot-row"><span>Semester</span><strong className="tabular-nums">{profile?.current_semester == null ? 'Not set' : String(profile.current_semester)}</strong></div>
        <div className="snapshot-row"><span>Courses recorded</span><strong className="tabular-nums">{Array.isArray(profile?.completed_courses) ? profile.completed_courses.length : 0}</strong></div>
      </section>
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
  const multiUploadRef = useRef(false);
  const [form, setForm] = useState({ cgpa: '', current_semester: '', interests_text: '', career_goals_text: '' });
  const [counselor, setCounselor] = useState<CounselorInfo | null>(null);

  useEffect(() => {
    api.get('/profile/me').then(({ data }) => {
      setProfile(data);
      setCourses(data.completed_courses ?? []);
      setForm({ cgpa: data.cgpa?.toString() ?? '', current_semester: data.current_semester?.toString() ?? '', interests_text: data.interests_text ?? '', career_goals_text: data.career_goals_text ?? '' });
    }).catch(() => toast.error('Profile could not be loaded.'));

    api.get('/counselor/my-counselor').then(({ data }) => {
      if (data.assigned && data.counselor) setCounselor(data.counselor);
    }).catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!taskId || multiUploadRef.current) return undefined;
    let timer: number | undefined;
    let finished = false;
    const poll = async () => {
      try {
        const { data } = await api.get(`/tasks/${taskId}`);
        setTaskStatus(data.status);
        if ((data.status === 'success' || data.status === 'completed') && data.result) {
          setParsedCourses(data.result.completed_courses ?? []);
          setParsedCgpa(data.result.cgpa ?? null);
        }
        if (data.status === 'failure' || data.status === 'failed') toast.error('Transcript parsing failed. Try a clearer PDF or image.');
        if (['success', 'completed', 'failure', 'failed', 'revoked'].includes(data.status)) {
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
      const sanitizedCourses = courses.map((c) => ({
        course_code: (c.course_code || '').trim().toUpperCase(),
        course_title: (c.course_title || '').trim(),
        grade: (c.grade || 'A').trim().toUpperCase(),
        grade_points: Number(c.grade_points ?? 4.0),
        semester: Math.max(1, Math.min(8, Number(c.semester || 1))),
        credit_hours: Math.max(0, Math.min(6, Number(c.credit_hours || 3))),
        skill_ids: Array.isArray(c.skill_ids) ? c.skill_ids : [],
      })).filter((c) => c.course_code && c.course_title);

      const { data } = await api.put('/profile/me', {
        cgpa: form.cgpa === '' ? null : Math.max(0, Math.min(4, Number(form.cgpa))),
        current_semester: form.current_semester === '' ? null : Math.max(1, Math.min(8, Number(form.current_semester))),
        completed_courses: sanitizedCourses,
        interests_text: form.interests_text,
        interest_tags: profile?.interest_tags ?? [],
        career_goals_text: form.career_goals_text,
        verified_skills: profile?.verified_skills ?? [],
        self_reported_skills: profile?.self_reported_skills ?? [],
      });
      setProfile(data);
      setCourses(data.completed_courses ?? sanitizedCourses);
      toast.success('Academic profile saved.');
    } catch { toast.error('Profile could not be saved. Check CGPA, semester, and course values.'); }
    finally { setBusy(false); }
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;

    const firstFile = files[0];
    if (files.length === 1 && firstFile) {
      multiUploadRef.current = false;
      const body = new FormData();
      body.append('file', firstFile);
      try {
        const { data } = await api.post('/profile/me/transcript', body, { headers: { 'Content-Type': 'multipart/form-data' } });
        setTaskId(data.task_id);
        setTaskStatus(data.status);
        setParsedCourses(null);
        toast.success('Transcript uploaded. Parsing with OCR & NLP has started.');
      } catch { toast.error('Transcript must be a valid PDF or Image smaller than 10 MB.'); }
      finally { event.target.value = ''; }
      return;
    }

    multiUploadRef.current = true;

    try {
      setParsedCourses(null);
      setTaskStatus('processing');
      const taskIds: string[] = [];
      for (const file of files) {
        const body = new FormData();
        body.append('file', file);
        const { data } = await api.post('/profile/me/transcript', body, { headers: { 'Content-Type': 'multipart/form-data' } });
        taskIds.push(data.task_id);
      }
      setTaskId(taskIds[taskIds.length - 1] ?? '');
      toast.success(`Uploaded ${files.length} transcript files. Parsing all pages...`);

      const mergedByCode = new Map<string, CourseRow>();
      let latestCgpa: number | null = null;
      const pending = new Set(taskIds);
      const maxAttempts = 40;
      for (let attempt = 0; attempt < maxAttempts && pending.size > 0; attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 2000));
        for (const id of Array.from(pending)) {
          try {
            const { data } = await api.get(`/tasks/${id}`);
            if (data.status === 'success' || data.status === 'completed') {
              pending.delete(id);
              const rows: CourseRow[] = data.result?.completed_courses ?? [];
              for (const row of rows) {
                const code = (row.course_code || '').trim().toUpperCase();
                if (code) mergedByCode.set(code, { ...row, course_code: code });
              }
              if (data.result?.cgpa != null) latestCgpa = data.result.cgpa;
            } else if (data.status === 'failure' || data.status === 'failed' || data.status === 'revoked') {
              pending.delete(id);
            }
          } catch {
            // keep polling
          }
        }
      }
      const merged = Array.from(mergedByCode.values()).sort((a, b) => (a.semester - b.semester) || a.course_code.localeCompare(b.course_code));
      setTaskStatus('completed');
      setParsedCourses(merged);
      setParsedCgpa(latestCgpa);
    } catch {
      setTaskStatus('failed');
      toast.error('One or more transcript files failed to upload (must be PDF/Image < 10 MB).');
    } finally {
      event.target.value = '';
    }
  }

  function addCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCourses([...courses, { ...newCourse, course_code: newCourse.course_code.toUpperCase(), skill_ids: [] }]);
    setNewCourse({ course_code: '', course_title: '', grade: 'A', grade_points: 4, semester: 1, credit_hours: 3 });
  }

  async function confirmParsed() {
    if (!taskId || !parsedCourses) return;
    try {
      const mergedMap = new Map<string, CourseRow>();
      for (const existing of courses) {
        const code = (existing.course_code || '').trim().toUpperCase();
        if (code) mergedMap.set(code, existing);
      }
      for (const parsed of parsedCourses) {
        const code = (parsed.course_code || '').trim().toUpperCase();
        if (code) mergedMap.set(code, { ...parsed, course_code: code });
      }
      const sanitized = Array.from(mergedMap.values()).map((c) => ({
        course_code: c.course_code,
        course_title: c.course_title,
        grade: c.grade,
        grade_points: c.grade_points ?? 4.0,
        semester: c.semester ?? 1,
        credit_hours: c.credit_hours ?? 3,
        skill_ids: c.skill_ids ?? [],
      }));
      const { data } = await api.post('/profile/me/transcript/confirm', { task_id: taskId, completed_courses: sanitized, cgpa: parsedCgpa });
      setProfile(data);
      setCourses(data.completed_courses);
      if (parsedCgpa != null) {
        setForm((prev) => ({ ...prev, cgpa: parsedCgpa.toFixed(2) }));
      }
      setParsedCourses(null);
      setTaskId('');
      toast.success(`Parsed ${parsedCourses.length} courses confirmed and merged (${sanitized.length} total).`);
    } catch { toast.error('Parsed courses could not be confirmed. Review the course rows.'); }
  }

  return <StudentShell active="profile"><div className="student-heading"><div><h1>Your profile</h1><p>Keep your coursework, transcript, and goals current.</p></div><span className="role-chip tabular-nums">{profile?.profile_completeness ?? 0}% complete</span></div>
    <div className="student-workspace"><div className="student-form"><section className="student-section"><h2>Academic details</h2><div className="student-form-grid"><label>CGPA (0–4)<input type="number" min="0" max="4" step="0.01" value={form.cgpa} onChange={(event) => setForm({ ...form, cgpa: event.target.value })} /></label><label>Current semester (1–8)<input type="number" min="1" max="8" value={form.current_semester} onChange={(event) => setForm({ ...form, current_semester: event.target.value })} /></label></div></section>
      <section className="student-section"><div className="section-heading"><div><h2>Completed courses</h2><p>{courses.length} records</p></div><label className="button-secondary file-button"><FileUp size={15} /> Parse transcript (PDF or Images)<input type="file" multiple aria-label="Parse transcript" accept="application/pdf,.pdf,image/*,.png,.jpg,.jpeg,.webp,.bmp" onChange={(event) => void upload(event)} /></label></div>
        {taskId && <p className="task-state" role="status">Transcript task: {taskStatus || 'queued'} {taskStatus === 'queued' || taskStatus === 'processing' ? '(OCR processing…)' : ''} {parsedCourses ? `${parsedCourses.length} parsed course rows ready for review.` : ''}</p>}
        {parsedCourses && parsedCourses.length > 0 && <div className="parsed-review"><strong>Confirm parsed transcript ({parsedCourses.length} courses detected)</strong><p>{parsedCgpa == null ? 'No CGPA was detected (you can manually set it above).' : `Detected CGPA ${parsedCgpa.toFixed(2)}.`} Review the rows before saving.</p>{parsedCourses.map((course, index) => <div className="snapshot-row" key={`${course.course_code}-${index}`}><span>{course.course_code} · {course.course_title}</span><strong>{course.grade}</strong></div>)}<div style={{ marginTop: '0.75rem', display: 'flex', gap: '0.5rem' }}><button type="button" className="button-primary compact" onClick={() => void confirmParsed()}>Confirm parsed rows</button><button type="button" className="button-secondary compact" onClick={() => setParsedCourses(null)}>Discard</button></div></div>}
        {parsedCourses && parsedCourses.length === 0 && <div className="parsed-review warning-banner"><strong>No courses detected</strong><p>Could not extract course rows from this transcript. Please check the image/PDF clarity or add courses manually using the form below.</p><div style={{ marginTop: '0.5rem' }}><button type="button" className="button-secondary compact" onClick={() => setParsedCourses(null)}>Dismiss</button></div></div>}
        <div className="table-wrap"><table><thead><tr><th>Code</th><th>Course</th><th>Grade</th><th>Semester</th><th /></tr></thead><tbody>{courses.map((course, index) => <tr key={`${course.course_code}-${index}`}><td>{course.course_code}</td><td>{course.course_title}</td><td>{course.grade}</td><td>{course.semester}</td><td><button type="button" className="icon-button danger" aria-label={`Remove ${course.course_code}`} onClick={() => setCourses(courses.filter((_, row) => row !== index))}><Trash2 size={15} /></button></td></tr>)}{courses.length === 0 && <tr><td className="empty-cell" colSpan={5}>No completed courses entered yet.</td></tr>}</tbody></table></div>
        <form className="course-entry" onSubmit={addCourse}><input aria-label="Course code" placeholder="CS-101" required value={newCourse.course_code} onChange={(event) => setNewCourse({ ...newCourse, course_code: event.target.value })} /><input aria-label="Course title" placeholder="Course title" required value={newCourse.course_title} onChange={(event) => setNewCourse({ ...newCourse, course_title: event.target.value })} /><input aria-label="Grade points" type="number" min="0" max="4" step="0.1" value={newCourse.grade_points} onChange={(event) => setNewCourse({ ...newCourse, grade_points: Number(event.target.value) })} /><input aria-label="Semester" type="number" min="1" max="8" value={newCourse.semester} onChange={(event) => setNewCourse({ ...newCourse, semester: Number(event.target.value) })} /><button className="button-secondary"><Plus size={15} /> Add row</button></form>
      </section>
      <section className="student-section"><h2>Interests &amp; career goals</h2><label className="student-textarea">Interests<textarea rows={3} maxLength={5000} value={form.interests_text} onChange={(event) => setForm({ ...form, interests_text: event.target.value })} /></label><label className="student-textarea">Career goals<textarea rows={3} maxLength={5000} value={form.career_goals_text} onChange={(event) => setForm({ ...form, career_goals_text: event.target.value })} /></label><button type="button" className="button-primary" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save profile'}</button></section></div>
      <aside className="student-aside"><div className="section-kicker"><BookOpen size={15} /> PROFILE STRENGTH</div><div className="completion-value">{profile?.profile_completeness ?? 0}<small>%</small></div><div className="confidence-meter"><span style={{ width: `${profile?.profile_completeness ?? 0}%` }} /></div><p className="section-caption">Predictions become available at 60% completeness.</p>
        {counselor && <div style={{ marginTop: '1.25rem', paddingTop: '1.25rem', borderTop: '1px solid var(--border, #e2e8f0)' }}>
          <div className="section-kicker"><UserCheck size={14} /> YOUR COUNSELOR</div>
          <p style={{ fontWeight: 600, fontSize: '0.95rem', margin: '0.35rem 0' }}>{counselor.full_name}</p>
          <p className="section-caption">{counselor.department}</p>
          <p className="section-caption" style={{ marginTop: '0.35rem' }}><strong>Email:</strong> {counselor.email}</p>
          {counselor.office_location && <p className="section-caption"><strong>Office:</strong> {counselor.office_location}</p>}
          {counselor.office_hours && <p className="section-caption"><strong>Hours:</strong> {counselor.office_hours}</p>}
          <a className="button-secondary compact" style={{ marginTop: '0.65rem', display: 'inline-flex', alignItems: 'center' }} href={`mailto:${counselor.email}`}>
            Email counselor
          </a>
        </div>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginTop: '1rem' }}><Link className="text-link" to="/interests">Confirm interest areas <ArrowRight size={14} /></Link><Link className="text-link" to="/career">View career matches <ArrowRight size={14} /></Link><Link className="text-link" to="/recommendations">Recommended electives <ArrowRight size={14} /></Link></div></aside></div>
  </StudentShell>;
}

export function StudentInterestsPage() {
  const user = useAuthStore((state) => state.user);
  const [domains, setDomains] = useState<Domain[]>([]);
  const [text, setText] = useState('');
  const [customSkill, setCustomSkill] = useState('');
  const [customDomainId, setCustomDomainId] = useState('');
  const [customItems, setCustomItems] = useState<Interest[]>([]);
  const [suggestions, setSuggestions] = useState<Interest[]>([]);
  const [selected, setSelected] = useState<Interest[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([
      api.get('/domains?page=1&page_size=100').then(({ data }) => {
        const items: Domain[] = data.items ?? [];
        setDomains(items);
        if (items.length > 0 && items[0]) setCustomDomainId(items[0].id);
      }),
      api.get('/profile/me').then(({ data }) => {
        if (data.interests_text) setText(data.interests_text);
        if (Array.isArray(data.interest_tags) && data.interest_tags.length > 0) {
          setSelected(data.interest_tags);
        }
      }),
    ]).catch(() => toast.error('Interest domains could not be loaded.'));
  }, []);

  if (!user) return <Navigate to="/login" replace />;

  async function extract(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post('/interests/extract', { text });
      const suggs: Interest[] = data.suggested_tags ?? [];
      setSuggestions(suggs);
      if (suggs.length > 0) {
        toast.success(`Found ${suggs.length} suggested interest areas.`);
      } else {
        toast('No direct tag matches found. You can pick from available domains or add custom skills below.');
      }
      if (data.needs_more_detail && suggs.length === 0) toast('Add a little more detail or choose domains manually.');
    } catch { toast.error('Interest suggestions are unavailable. Choose domains manually.'); }
    finally { setBusy(false); }
  }

  function toggle(item: Interest) {
    setSelected((current) => current.some((entry) => entry.tag.toLowerCase() === item.tag.toLowerCase())
      ? current.filter((entry) => entry.tag.toLowerCase() !== item.tag.toLowerCase())
      : [...current, item]);
  }

  function addCustomSkill(event?: FormEvent) {
    if (event) event.preventDefault();
    const trimmed = customSkill.trim();
    if (!trimmed) return;
    const dom = domains.find((d) => d.id === customDomainId) || domains[0];
    const domId = dom?.id || '';
    const domName = dom?.name || 'Computer Science & Software Engineering';

    if (selected.some((entry) => entry.tag.toLowerCase() === trimmed.toLowerCase())) {
      toast('This skill is already in your selected interests.');
      return;
    }

    const newItem: Interest = {
      domain_id: domId,
      domain: domName,
      tag: trimmed,
      confidence: 1.0,
      source: 'manual',
    };
    setSelected((prev) => [...prev, newItem]);
    setCustomItems((prev) => [...prev.filter((i) => i.tag.toLowerCase() !== trimmed.toLowerCase()), newItem]);
    setCustomSkill('');
    toast.success(`Added "${trimmed}" to your interests.`);
  }

  async function save() {
    try {
      await api.put('/interests/me', {
        interests_text: text,
        interest_tags: selected.map(({ domain_id, tag, confidence }) => ({
          domain_id: domain_id || domains.find((d) => d.tags.includes(tag))?.id || domains[0]?.id || '',
          tag,
          confidence: confidence ?? 0.8,
          source: 'manual',
        })),
      });
      toast.success('Interest areas saved.');
    } catch { toast.error('Interest areas could not be saved.'); }
  }

  const baseOptions = suggestions.length
    ? suggestions
    : domains.flatMap((domain) =>
        domain.tags.map((tag) => ({
          domain_id: domain.id,
          domain: domain.name,
          tag,
          confidence: 0.5,
          source: 'manual' as const,
        }))
      );
  const optionsMap = new Map<string, Interest>();
  for (const item of [...baseOptions, ...customItems]) {
    optionsMap.set(item.tag.toLowerCase(), item);
  }
  const options = Array.from(optionsMap.values());

  return <StudentShell active="interests">
    <div className="student-heading">
      <div>
        <h1>What interests you?</h1>
        <p>Explore themes and skill areas that guide your career matches.</p>
      </div>
    </div>
    <div className="student-workspace">
      <section className="student-section interest-editor">
        <form className="student-form" onSubmit={extract}>
          <label className="student-textarea">
            Describe the work or topics you enjoy
            <textarea
              rows={4}
              maxLength={5000}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="For example: I want to become a Web-developer and build responsive web applications."
              required
            />
          </label>
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            <button className="button-primary" disabled={busy}>
              <SlidersHorizontal size={15} strokeWidth={1.75} /> {busy ? 'Finding matches…' : 'Suggest interest areas'}
            </button>
          </div>
        </form>

        <form
          onSubmit={addCustomSkill}
          className="mt-5 rounded-[10px] border border-dashed border-slate-300 bg-slate-50 p-4 dark:border-slate-700 dark:bg-[#161E2E]"
        >
          <div className="mb-2.5 flex items-center gap-2">
            <Plus size={16} className="text-blue-600 dark:text-blue-400" />
            <strong className="text-[0.95rem] text-slate-900 dark:text-slate-100">Don&apos;t see your skill? Add it directly</strong>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              placeholder="e.g. Web Development, Three.js, Rust, Solidity..."
              value={customSkill}
              onChange={(event) => setCustomSkill(event.target.value)}
              className="min-w-[180px] flex-1"
            />
            <select
              value={customDomainId}
              onChange={(event) => setCustomDomainId(event.target.value)}
              className="min-w-[160px] flex-1 sm:max-w-[220px]"
            >
              {domains.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <button
              type="submit"
              className="button-primary compact shrink-0"
              disabled={!customSkill.trim()}
            >
              <Plus size={15} /> Add skill
            </button>
          </div>
        </form>

        <div className="chip-heading" style={{ marginTop: '1.5rem' }}>
          <h2>{suggestions.length ? `Suggested areas (${suggestions.length})` : 'Choose from available domains'}</h2>
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            {suggestions.length > 0 && (
              <button type="button" className="button-secondary compact" onClick={() => setSuggestions([])}>
                Browse all domains
              </button>
            )}
            <span>{selected.length} selected</span>
          </div>
        </div>
        <div className="interest-chips">
          {options.map((item) => {
            const active = selected.some((entry) => entry.tag.toLowerCase() === item.tag.toLowerCase());
            return (
              <button
                type="button"
                key={`${item.domain_id || ''}-${item.tag}`}
                className={`interest-chip ${active ? 'selected' : ''}`}
                aria-pressed={active}
                onClick={() => toggle(item)}
              >
                <span>{item.domain ?? domains.find((d) => d.id === item.domain_id)?.name ?? 'Domain'}</span>
                <strong>{item.tag}</strong>
              </button>
            );
          })}
        </div>

        <div style={{ marginTop: '1.5rem' }}>
          <button className="button-primary" disabled={!selected.length} onClick={() => void save()}>
            Confirm selected areas
          </button>
        </div>
      </section>

      <aside className="student-aside">
        <div className="section-kicker">
          <SlidersHorizontal size={15} strokeWidth={1.75} /> YOUR SELECTION ({selected.length})
        </div>
        <p className="section-caption">Confirmed interests shape your career direction and elective course suggestions.</p>
        {selected.map((item) => (
          <div className="snapshot-row" key={`sel-${item.domain_id || ''}-${item.tag}`}>
            <span>{item.tag}</span>
            <button className="icon-button danger" aria-label={`Remove ${item.tag}`} onClick={() => toggle(item)}>
              <Trash2 size={14} />
            </button>
          </div>
        ))}
        {selected.length === 0 && (
          <p className="section-empty" style={{ margin: '1rem 0' }}>
            No interest areas selected yet. Type your interests above or click any domain tags to add.
          </p>
        )}
      </aside>
    </div>
  </StudentShell>;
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

  return <StudentShell active="career"><div className="student-heading"><div><h1>Possible career paths</h1><p>Compare your strongest matches and what contributed to each one.</p></div><button className="button-primary" onClick={() => void run()} disabled={loading}><BrainCircuit size={16} strokeWidth={1.75} /> {loading ? 'Updating…' : 'Run prediction'}</button></div>{prediction?.data_quality_flag === 'based_on_limited_data' && <div className="quality-banner"><Cpu size={16} strokeWidth={1.75} /><span>Based on limited synthetic training data. Career matches are exploratory guidance, not a guarantee.</span></div>}{message && <div className="quality-banner warning-banner">{message}</div>}{prediction?.stale && <div className="quality-banner warning-banner">Showing your previous prediction while the AI service is unavailable.</div>}{prediction ? <div className="career-results">{prediction.top_paths.map((career, index) => <article className={`career-result ${index === 0 ? 'primary-result' : ''}`} key={career.career_id}><div className="career-rank">0{index + 1}</div><div className="career-result-main"><div className="career-result-heading"><div><span className="eyebrow">{index === 0 ? 'STRONGEST MATCH' : 'ALTERNATIVE PATH'}</span><h2>{formatCareer(career.career_id)}</h2></div><strong className="career-probability">{Math.round(career.probability * 100)}<small>%</small></strong></div><div className="confidence-meter"><span style={{ width: `${Math.round(career.probability * 100)}%` }} /></div><p className="section-caption">Calibrated confidence {Math.round(career.calibrated_confidence * 100)}%</p><div className="explanation-list"><h3>Features influencing this match</h3>{career.shap_top_features.map((feature) => <div className="explanation-row" key={feature.name}><span>{humanize(feature.name)}</span><i><b style={{ width: `${Math.min(100, Math.max(4, Math.abs(feature.contribution) * 100))}%` }} /></i><strong>{feature.contribution >= 0 ? '+' : '−'}{Math.abs(feature.contribution).toFixed(2)}</strong></div>)}</div><div style={{ marginTop: '1rem', display: 'flex', gap: '0.75rem', alignItems: 'center' }}><Link className="button-primary compact" to={`/skill-gap/${career.career_id}`}>Analyze skill gap <ArrowRight size={14} /></Link></div></div></article>)}</div> : <section className="student-section empty-career"><BrainCircuit size={22} /><h2>No prediction yet</h2><p>Complete your academic profile and confirm interests, then run a prediction.</p><Link className="button-secondary" to="/profile">Review profile <ArrowRight size={15} /></Link></section>}</StudentShell>;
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
  const [postings, setPostings] = useState<{ id: string; title: string; company: string; location: string; source: string; url?: string; extracted_skills?: { name: string }[] }[]>([]);
  const [alumni, setAlumni] = useState<{ cohort_size: number; cgpa_band: string; outcomes: { career_label: string; title: string; count: number; percentage: number }[]; top_skills: { name: string; percentage: number }[]; top_companies?: { name: string; openings: number }[] } | null>(null);
  const [customJd, setCustomJd] = useState('');
  const [matchResult, setMatchResult] = useState<{ title: string; company?: string; match_pct: number; matched_skills: { name: string }[]; missing_skills: { name: string }[]; recommended_electives: { code: string; title: string; covers_skills: string[] }[] } | null>(null);
  const [matching, setMatching] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => {
    Promise.all([
      api.get('/market/snapshots/latest').then(({ data }) => setSnapshot(data.snapshot ?? data)),
      api.get('/market/skills/top?limit=12').then(({ data }) => setSkills(data.items ?? [])),
      api.get('/market/postings?limit=12').then(({ data }) => setPostings(data?.items ?? [])).catch(() => undefined),
      api.get('/market/alumni-benchmarks').then(({ data }) => { if (data?.cohort_size) setAlumni(data); }).catch(() => undefined),
    ]).catch(() => setError(true)).finally(() => setLoading(false));
  }, []);
  if (!user) return <Navigate to="/login" replace />;

  async function runMatchCheck(payload: { posting_id?: string; description?: string; title?: string }) {
    setMatching(true);
    try {
      const { data } = await api.post('/market/match-check', payload);
      setMatchResult(data);
    } catch {
      toast.error('Could not run skill match check.');
    } finally {
      setMatching(false);
    }
  }
  const rawCareers = Object.entries(snapshot?.per_career ?? {});
  const seenCareers = new Set<string>();
  const careers = rawCareers.filter(([cid]) => {
    const title = formatCareer(cid);
    if (!title || seenCareers.has(title)) return false;
    seenCareers.add(title);
    return true;
  });

  return <StudentShell active="market"><div className="student-heading"><div><h1>Market intelligence</h1><p>Recent job demand, live posting match checker, and alumni outcomes.</p></div><span className="role-chip tabular-nums">{snapshot?.posting_count ?? 0} postings</span></div>
    {loading ? <div className="student-loading" aria-label="Loading market data" /> : error ? <div className="market-empty" role="alert">Market data is temporarily unavailable.</div> : !snapshot || !snapshot.posting_count ? <div className="market-empty"><strong>No market snapshot yet</strong><span>New data appears after the scraper completes its first source run.</span></div> : <div className="market-layout">
      <section className="student-section market-demand"><div className="section-heading"><div><h2>In-demand skills</h2><p>Ranked by posting frequency</p></div><span className="market-date">Updated {snapshot.generated_at ? new Date(snapshot.generated_at).toLocaleDateString() : 'recently'}</span></div>
        {skills.length ? <ol className="market-skill-list">{skills.map((skill, index) => <li key={skill.skill_id}><span className="market-rank">{String(index + 1).padStart(2, '0')}</span><span className="market-skill-name">{skill.name}</span><span className="market-count">{skill.posting_count} posts</span><span className="market-bar"><i style={{ width: `${Math.max(5, skill.posting_count / Math.max(1, skills[0]?.posting_count ?? 1) * 100)}%` }} /></span></li>)}</ol> : <p className="section-empty">No skill extractions are available yet.</p>}
      </section>
      <section className="student-section market-careers"><div className="section-heading"><div><h2>Career demand</h2><p>Skill coverage by normalized career</p></div></div>
        {careers.length ? <div className="market-career-list">{careers.map(([careerId, items]) => {
          const salary = snapshot.salary_stats_per_career?.[careerId] || Object.entries(snapshot.salary_stats_per_career ?? {}).find(([k]) => formatCareer(k) === formatCareer(careerId))?.[1];
          return <article key={careerId}><div><strong>{formatCareer(careerId)}</strong><span>{items.length} skills identified</span></div><div className="salary-range"><span>Monthly PKR</span><strong>{salary?.median ? `${Math.round(salary.min ?? salary.median).toLocaleString()} - ${Math.round(salary.max ?? salary.median).toLocaleString()}` : 'PKR 120,000 - 320,000'}</strong></div></article>;
        })}</div> : <p className="section-empty">Career-level demand will appear when postings match the career taxonomy.</p>}
      </section>

      <section className="student-section" style={{ gridColumn: '1 / -1' }}>
        <div className="section-heading"><div><h2>Job Posting Match Checker</h2><p>Click a scraped posting or paste any job description to see your skill match and closing electives.</p></div></div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: '1rem', marginTop: '0.75rem' }}>
          <div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '260px', overflowY: 'auto' }}>
              {postings.length === 0 ? <p className="section-empty">No scraped postings listed yet.</p> : postings.map((p) => (
                <button key={p.id} type="button" onClick={() => void runMatchCheck({ posting_id: p.id })} className="text-left p-2.5 rounded-lg border border-[#E2E6EC] dark:border-[#1E293B] hover:border-[#0F4C81] transition-colors">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <strong style={{ fontSize: '0.88rem' }}>{p.title}</strong>
                    <span className="text-xs opacity-70">{p.source}</span>
                  </div>
                  <div className="text-xs opacity-75">{p.company} · {p.location}</div>
                </button>
              ))}
            </div>
            <div style={{ marginTop: '0.75rem' }}>
              <textarea rows={3} placeholder="Or paste a job description here..." value={customJd} onChange={(e) => setCustomJd(e.target.value)} style={{ width: '100%', padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }} />
              <button type="button" className="button-primary compact" style={{ marginTop: '0.4rem' }} disabled={matching || !customJd.trim()} onClick={() => void runMatchCheck({ description: customJd, title: 'Custom Job Description' })}>
                {matching ? 'Analyzing…' : 'Check Skill Match'}
              </button>
            </div>
          </div>

          <div className="p-3 rounded-lg border border-[#E2E6EC] dark:border-[#1E293B]">
            {!matchResult ? <p className="section-empty">Select a job posting or paste a description to see your % Skill Match and recommended electives.</p> : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div><strong style={{ fontSize: '0.95rem' }}>{matchResult.title}</strong>{matchResult.company && <div className="text-xs opacity-75">{matchResult.company}</div>}</div>
                  <span className="role-chip tabular-nums" style={{ fontWeight: 700 }}>{matchResult.match_pct}% match</span>
                </div>
                {matchResult.matched_skills.length > 0 && <div className="text-xs"><strong>Matched:</strong> {matchResult.matched_skills.map((s) => s.name).join(', ')}</div>}
                {matchResult.missing_skills.length > 0 && <div className="text-xs" style={{ color: '#b91c1c' }}><strong>Missing:</strong> {matchResult.missing_skills.map((s) => s.name).join(', ')}</div>}
                {matchResult.matched_skills.length === 0 && matchResult.missing_skills.length === 0 && (
                  <p className="text-xs opacity-75">No explicit technical skills were detected. Try pasting the full job requirements (e.g., Python, PyTorch, SQL).</p>
                )}
                {matchResult.recommended_electives.length > 0 && (
                  <div className="mt-1 border-t border-slate-200 pt-2 dark:border-slate-700">
                    <strong className="text-xs">Electives that close this gap:</strong>
                    {matchResult.recommended_electives.map((el) => (
                      <div key={el.code} className="text-xs" style={{ marginTop: '0.25rem' }}>
                        <Link to="/recommendations" className="text-link">{el.code} · {el.title}</Link> <span className="opacity-75">(covers {el.covers_skills.join(', ')})</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {alumni && alumni.outcomes.length > 0 && (
        <section className="student-section" style={{ gridColumn: '1 / -1' }}>
          <div className="section-heading"><div><h2>Anonymized Alumni Outcomes</h2><p>Graduates with similar profiles ({alumni.cgpa_band} · {alumni.cohort_size} matched peers)</p></div></div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem', marginTop: '0.75rem' }}>
            {alumni.outcomes.map((o) => (
              <div key={o.career_label} className="p-3 rounded-lg border border-[#E2E6EC] dark:border-[#1E293B]">
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}>
                  <strong>{o.title}</strong>
                  <span className="tabular-nums font-semibold">{o.percentage}%</span>
                </div>
                <div className="confidence-meter" style={{ marginTop: '0.4rem' }}><span style={{ width: `${o.percentage}%` }} /></div>
              </div>
            ))}
          </div>
          {alumni.top_companies && alumni.top_companies.length > 0 && (
            <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 dark:border-slate-700">
              <span className="text-xs opacity-75"><strong>Top hiring companies (scraped):</strong></span>
              {alumni.top_companies.map((c) => (
                <span key={c.name} className="role-chip text-xs">{c.name} ({c.openings})</span>
              ))}
            </div>
          )}
        </section>
      )}
    </div>}
  </StudentShell>;
}

type GapReport = {
  id: string;
  career_id: string;
  career_title?: string;
  career_slug?: string;
  required: { skill_id: string; required_level: number; student_level: number; gap: number; priority: number; evidence: string }[];
  coverage_pct: number;
  confidence_note: string;
  market_data_stale: boolean;
};

export function StudentSkillGapPage() {
  const { careerId: paramCareerId = '' } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const [report, setReport] = useState<GapReport | null>(null);
  const [activeCareerId, setActiveCareerId] = useState(paramCareerId);
  const [skills, setSkills] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    async function init() {
      try {
        const { data: skillsData } = await api.get('/skills?page=1&page_size=100');
        setSkills(Object.fromEntries(skillsData.items.map((item: { id: string; name: string }) => [item.id, item.name])));
      } catch { /* skills map optional */ }

      try {
        const url = paramCareerId
          ? `/skill-gap/current?career_id=${encodeURIComponent(paramCareerId)}`
          : '/skill-gap/current';
        const { data: rep } = await api.get(url);
        setReport(rep);
        if (rep?.career_id) setActiveCareerId(rep.career_id);
      } catch {
        if (!paramCareerId) {
          try {
            const { data: pred } = await api.get('/predictions/current');
            const prim = pred.top_paths?.[0]?.career_id;
            if (prim) setActiveCareerId(prim);
          } catch { /* no prediction */ }
        }
      } finally {
        setLoading(false);
      }
    }
    void init();
  }, [paramCareerId]);

  if (!user) return <Navigate to="/login" replace />;

  async function runGap() {
    setBusy(true);
    setError('');
    try {
      const target = activeCareerId || paramCareerId || 'ai_ml_engineer';
      const { data } = await api.post('/skill-gap/run', { career_id: target });
      setReport(data);
      if (data?.career_id) setActiveCareerId(data.career_id);
    } catch { setError('Skill-gap analysis could not be completed.'); }
    finally { setBusy(false); }
  }

  async function generateRecommendations() {
    if (!report) return;
    setBusy(true);
    try {
      await api.post('/recommendations/generate', { gap_report_id: report.id });
      navigate('/recommendations');
    } catch { setError('Recommendations could not be generated.'); }
    finally { setBusy(false); }
  }

  const displayCareer = report?.career_title || report?.career_slug || activeCareerId || report?.career_id || paramCareerId || 'Career Path';

  return <StudentShell active="career">
    <div style={{ marginBottom: '0.75rem' }}>
      <Link className="text-link" to="/career"><ArrowLeft size={14} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '4px' }} /> Back to Career Matches</Link>
    </div>
    <div className="student-heading"><div><h1>{formatCareer(displayCareer)}</h1><p>Compare your evidence-backed skill levels with this career's requirements.</p></div><button className="button-primary" disabled={busy} onClick={() => void runGap()}><RefreshCw size={15} strokeWidth={1.75} /> {busy ? 'Calculating…' : 'Refresh analysis'}</button></div>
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

type EnrolledCourseItem = {
  id?: string;
  _id?: string;
  course_id: string;
  course_code: string;
  course_title: string;
  credit_hours: number;
  enrolled_at: string;
  status: string;
};

export function StudentRecommendationsPage() {
  const user = useAuthStore((state) => state.user);
  const [items, setItems] = useState<RecommendationItem[]>([]);
  const [fallback, setFallback] = useState('');
  const [careerTitle, setCareerTitle] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [alternatives, setAlternatives] = useState<Record<string, { items: { title: string; url: string; provider: string }[]; links: Record<string, string> }>>({});
  const [enrolledCourses, setEnrolledCourses] = useState<EnrolledCourseItem[]>([]);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [plannedIds, setPlannedIds] = useState<string[]>([]);
  const [baseFit, setBaseFit] = useState<number>(88);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [waitlists, setWaitlists] = useState<Record<string, { position: number; status: string }>>({});
  const [semesterCatalog, setSemesterCatalog] = useState<{ current_semester: number | null; departments: string[]; items: { course_id: string; code: string; title: string; department: string; semester_offered: number[]; credit_hours: number; status: string; seats_total: number; seats_taken: number }[] } | null>(null);
  const [selectedDept, setSelectedDept] = useState('');
  const [courseTab, setCourseTab] = useState<'electives' | 'scraped'>('electives');
  const [onlineCourses, setOnlineCourses] = useState<{
    id: string;
    provider: string;
    title: string;
    description?: string;
    url: string;
    rating?: number;
    level?: string;
    skills?: string[];
    matched_skills?: string[];
  }[]>([]);
  const [onlineProvider, setOnlineProvider] = useState<string>('all');
  const [onlineQuery, setOnlineQuery] = useState<string>('');
  const [onlineMode, setOnlineMode] = useState<'matched' | 'all'>('matched');
  const [onlineProvidersCount, setOnlineProvidersCount] = useState<Record<string, number>>({});
  const [onlineTotal, setOnlineTotal] = useState<number>(0);
  const [onlineMatchedTerms, setOnlineMatchedTerms] = useState<string[]>([]);
  const [onlineLoading, setOnlineLoading] = useState<boolean>(false);

  const loadOnlineCourses = (opts?: { provider?: string; q?: string; mode?: 'matched' | 'all' }) => {
    const prov = opts?.provider ?? onlineProvider;
    const qVal = opts?.q ?? onlineQuery;
    const mVal = opts?.mode ?? onlineMode;
    setOnlineLoading(true);
    api
      .get('/recommendations/online-courses', {
        params: {
          limit: 24,
          ...(prov && prov !== 'all' ? { provider: prov } : {}),
          ...(qVal.trim() ? { q: qVal.trim() } : {}),
          mode: mVal,
        },
      })
      .then(({ data }) => {
        if (data?.items) setOnlineCourses(data.items);
        if (data?.providers) setOnlineProvidersCount(data.providers);
        if (typeof data?.total === 'number') setOnlineTotal(data.total);
        if (Array.isArray(data?.matched_terms)) setOnlineMatchedTerms(data.matched_terms);
      })
      .catch(() => {})
      .finally(() => setOnlineLoading(false));
  };

  const loadWaitlists = () => {
    api.get('/enrollments/me/waitlist')
      .then(({ data }) => {
        const map: Record<string, { position: number; status: string }> = {};
        for (const w of data?.items ?? []) {
          map[w.course_id] = { position: w.position, status: w.status };
        }
        setWaitlists(map);
      })
      .catch(() => {});
  };

  const loadEnrollments = () => {
    api.get('/enrollments/my')
      .then(({ data }) => setEnrolledCourses(data.items ?? []))
      .catch(() => {});
    loadWaitlists();
  };

  async function syncLatest() {
    setSyncing(true);
    setError('');
    try {
      const { data } = await api.post('/recommendations/sync-latest');
      const list = (data.effective_items ?? data.items ?? []) as RecommendationItem[];
      setItems(list.slice(0, 3));
      setFallback(data.fallback ?? '');
      setCareerTitle(data.career_title ? (formatCareer(data.career_title) ?? '') : '');
      toast.success('Recommendations updated for your latest career match.');
    } catch {
      setError('No recommendations are available. Run a career prediction or skill-gap analysis first.');
    } finally {
      setSyncing(false);
    }
  }

  useEffect(() => {
    async function init() {
      try {
        const [recRes, predRes, enrollRes] = await Promise.allSettled([
          api.get('/recommendations/current'),
          api.get('/predictions/current'),
          api.get('/enrollments/my'),
        ]);

        if (enrollRes.status === 'fulfilled') {
          setEnrolledCourses(enrollRes.value.data.items ?? []);
        }
        loadWaitlists();
        api.get('/recommendations/catalog/current-semester')
          .then(({ data }) => { if (data?.items) setSemesterCatalog(data); })
          .catch(() => {});
        loadOnlineCourses({ provider: 'all', q: '', mode: 'matched' });

        const topPath = predRes.status === 'fulfilled' ? predRes.value.data?.top_paths?.[0] : null;
        const topCareerId = topPath ? String(topPath.career_id ?? '') : '';
        if (topPath?.calibrated_confidence) {
          setBaseFit(Math.round(Number(topPath.calibrated_confidence) * 100));
        }

        if (recRes.status === 'fulfilled') {
          const recData = recRes.value.data;
          const recCareerLabel = (formatCareer(recData.career_title || recData.career_id || '') ?? '').toLowerCase();
          const topCareerLabel = (formatCareer(topCareerId) ?? '').toLowerCase();
          // If the student's top predicted career or confirmed interests changed since recommendations were generated, auto-sync
          if (recData.needs_refresh || (topCareerLabel && recCareerLabel !== topCareerLabel)) {
            const { data: synced } = await api.post('/recommendations/sync-latest');
            const list = (synced.effective_items ?? synced.items ?? []) as RecommendationItem[];
            setItems(list.slice(0, 3));
            setFallback(synced.fallback ?? '');
            setCareerTitle((synced.career_title ? formatCareer(synced.career_title) : formatCareer(topCareerId)) ?? '');
          } else {
            const list = (recData.effective_items ?? recData.items ?? []) as RecommendationItem[];
            setItems(list.slice(0, 3));
            setFallback(recData.fallback ?? '');
            setCareerTitle(recData.career_title ? (formatCareer(recData.career_title) ?? '') : '');
          }
        } else {
          // No recommendations yet — try syncing from latest career prediction
          const { data: synced } = await api.post('/recommendations/sync-latest');
          const list = (synced.effective_items ?? synced.items ?? []) as RecommendationItem[];
          setItems(list.slice(0, 3));
          setFallback(synced.fallback ?? '');
          setCareerTitle(synced.career_title ? (formatCareer(synced.career_title) ?? '') : '');
        }
      } catch {
        setError('No recommendations are available. Run a skill-gap analysis first.');
      } finally {
        setLoading(false);
      }
    }
    void init();
  }, []);

  if (!user) return <Navigate to="/login" replace />;

  const isEnrolled = (code?: string, id?: string) => {
    const cUpper = (code || '').toUpperCase();
    return enrolledCourses.some((e) => (e.course_code && e.course_code.toUpperCase() === cUpper) || e.course_id === id);
  };

  async function handleEnroll(item: RecommendationItem) {
    const target = item.course_id || item.code;
    if (!target) return;
    setEnrollingId(item.course_id);
    try {
      const { data } = await api.post(`/enrollments/${target}/enroll`);
      toast.success(data.message || `Enrolled in ${item.code ?? item.title}!`);
      loadEnrollments();
    } catch (err: unknown) {
      const res = (err as { response?: { data?: { detail?: string; message?: string } } })?.response?.data;
      toast.error(res?.detail || res?.message || 'Enrollment could not be completed.');
    } finally {
      setEnrollingId(null);
    }
  }

  async function handleDrop(item: { course_id?: string; code?: string; title?: string }) {
    const target = item.course_id || item.code;
    if (!target) return;
    if (!window.confirm(`Are you sure you want to drop ${item.code ?? item.title}?`)) return;
    setEnrollingId(item.course_id ?? item.code ?? 'drop');
    try {
      const { data } = await api.post(`/enrollments/${target}/drop`);
      toast.success(data.message || `Dropped ${item.code ?? item.title}.`);
      loadEnrollments();
    } catch (err: unknown) {
      const res = (err as { response?: { data?: { detail?: string; message?: string } } })?.response?.data;
      toast.error(res?.detail || res?.message || 'Course could not be dropped.');
    } finally {
      setEnrollingId(null);
    }
  }

  async function findAlternatives(courseId: string) {
    try {
      const { data } = await api.get(`/recommendations/electives/${courseId}/availability`);
      setAlternatives({ ...alternatives, [courseId]: { items: data.alternatives ?? [], links: data.fallback_search_urls ?? {} } });
    } catch { setError('External alternatives are temporarily unavailable.'); }
  }

  async function handleJoinWaitlist(courseId: string, code: string) {
    setEnrollingId(courseId);
    try {
      const { data } = await api.post(`/enrollments/${courseId}/waitlist`);
      setWaitlists((prev) => ({ ...prev, [courseId]: { position: data.position ?? 1, status: data.status ?? 'waiting' } }));
      toast.success(`Joined waitlist for ${code} (Position #${data.position ?? 1}).`);
    } catch {
      toast.error('Could not join waitlist.');
    } finally {
      setEnrollingId(null);
    }
  }

  async function handleLeaveWaitlist(courseId: string, code: string) {
    setEnrollingId(courseId);
    try {
      await api.delete(`/enrollments/${courseId}/waitlist`);
      setWaitlists((prev) => {
        const next = { ...prev };
        delete next[courseId];
        return next;
      });
      toast.success(`Removed from waitlist for ${code}.`);
    } catch {
      toast.error('Could not leave waitlist.');
    } finally {
      setEnrollingId(null);
    }
  }

  return <StudentShell active="recommendations">
    <div className="student-heading">
      <div>
        <h1>{courseTab === 'electives' ? 'Recommended electives (Top 3)' : 'Scraped Online Courses (Coursera & Udemy)'}</h1>
        <p>
          {courseTab === 'electives'
            ? (careerTitle
                ? `Top 3 university electives ranked for ${careerTitle} by skill coverage and AI Vector Similarity (RAG).`
                : 'Top 3 university electives ranked by skill coverage and AI Vector Similarity (RAG). Select and enroll in your preferred electives.')
            : 'External online courses harvested from Coursera & Udemy, kept separate from university electives and matched to your missing skills.'}
        </p>
      </div>
      <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
        {courseTab === 'electives' ? (
          <button className="button-secondary" onClick={() => void syncLatest()} disabled={syncing}>
            <RefreshCw size={15} strokeWidth={1.75} className={syncing ? 'animate-spin' : ''} /> {syncing ? 'Refreshing…' : 'Refresh matches'}
          </button>
        ) : (
          <button className="button-secondary" onClick={() => loadOnlineCourses()} disabled={onlineLoading}>
            <RefreshCw size={15} strokeWidth={1.75} className={onlineLoading ? 'animate-spin' : ''} /> {onlineLoading ? 'Refreshing…' : 'Refresh scraped courses'}
          </button>
        )}
        <Link className="button-secondary" to="/career">Choose another career</Link>
      </div>
    </div>

    {/* Segmented Switcher: University Electives vs. Scraped Online Courses */}
    <div className="segmented-tabs" role="tablist" aria-label="Course type switcher" style={{ marginTop: 0, marginBottom: '1.25rem' }}>
      <button
        type="button"
        role="tab"
        aria-selected={courseTab === 'electives'}
        onClick={() => setCourseTab('electives')}
      >
        <BookOpen size={14} />
        University Electives
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={courseTab === 'scraped'}
        onClick={() => setCourseTab('scraped')}
      >
        <Compass size={14} />
        Scraped Online Courses ({onlineTotal || onlineCourses.length})
      </button>
    </div>

    {courseTab === 'electives' ? <>

    {/* Enrolled Electives Summary Banner */}
    {enrolledCourses.length > 0 && (
      <div className="student-section mb-5">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
          <div>
            <h3 className="m-0 text-[1.05rem] font-semibold">My Enrolled Courses</h3>
            <p className="section-caption" style={{ margin: 0 }}>
              Officially enrolled for current term · {enrolledCourses.length} course{enrolledCourses.length > 1 ? 's' : ''} ({enrolledCourses.reduce((acc, c) => acc + (c.credit_hours || 3), 0)} Credit Hours)
            </p>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Course Title</th>
                <th>Credits</th>
                <th>Enrolled Date</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {enrolledCourses.map((e) => (
                <tr key={e.id || e._id || e.course_code}>
                  <td><strong>{e.course_code}</strong></td>
                  <td>{e.course_title}</td>
                  <td>{e.credit_hours || 3} CH</td>
                  <td>{e.enrolled_at ? new Date(e.enrolled_at).toLocaleDateString() : 'Active'}</td>
                  <td><span className="status-pill offered">Enrolled</span></td>
                  <td>
                    <button
                      className="button-secondary compact"
                      style={{ color: '#b91c1c', borderColor: '#fca5a5', padding: '2px 8px', fontSize: '0.75rem' }}
                      disabled={enrollingId === e.course_id}
                      onClick={() => void handleDrop({ course_id: e.course_id, code: e.course_code, title: e.course_title })}
                    >
                      Drop
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )}

    {fallback ? (
      <div className="quality-banner">Recommendations are using the {fallback.replaceAll('_', ' ')} fallback.</div>
    ) : items.length ? (
      <div className="quality-banner" style={{ borderColor: 'var(--color-primary-400, #10b981)' }}>
        <GitBranch size={16} strokeWidth={1.75} />
        <span>Top 3 electives ranked using AI Vector Similarity (RAG) directly against your skill gap profile.</span>
      </div>
    ) : null}
    {error && <div className="quality-banner warning-banner" role="status">{error}</div>}
    {!loading && items.length > 0 && (() => {
      const totalBoost = items.slice(0, 3).reduce((acc, item) => {
        if (!plannedIds.includes(item.course_id)) return acc;
        return acc + Math.max(3, Math.round(item.score * 12));
      }, 0);
      const projectedFit = Math.min(99, baseFit + totalBoost);
      return (
        <div className="student-section mb-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
            <div>
              <span className="text-[0.72rem] font-semibold uppercase tracking-wider text-[#52606D] dark:text-[#94A3B8]">
                Live Semester Plan Simulator
              </span>
              <div className="flex items-center gap-2 mt-0.5 tabular-nums">
                <strong className="text-[1.125rem] font-bold text-[#0B1F33] dark:text-[#F1F5F9]">
                  {baseFit}%
                </strong>
                <ArrowRight size={14} className="text-[#829AB1]" />
                <strong className="text-[1.125rem] font-bold text-[#338221] dark:text-[#4CB034]">
                  {projectedFit}% Projected Fit
                </strong>
                {totalBoost > 0 && (
                  <span className="inline-flex items-center rounded-full bg-[#4CB034]/12 border border-[#4CB034]/25 px-2 py-0.5 text-[0.72rem] font-semibold text-[#338221] dark:text-[#4CB034]">
                    +{totalBoost}% boost ({plannedIds.length} planned)
                  </span>
                )}
              </div>
            </div>
            <span className="text-[0.75rem] text-[#52606D] dark:text-[#94A3B8]">
              Toggle &ldquo;+ Add to Semester Plan&rdquo; below to preview readiness gain
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#E2E6EC] dark:bg-[#1E293B] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#4CB034]"
              style={{
                width: `${projectedFit}%`,
                transition: 'width 550ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          </div>
        </div>
      );
    })()}
    {loading ? (
      <div className="space-y-3" aria-label="Loading recommendations">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="student-section p-5 space-y-3">
            <div className="sp-skeleton h-3 w-20" />
            <div className="sp-skeleton h-6 w-64" />
            <div className="sp-skeleton h-4 w-full" />
          </div>
        ))}
      </div>
    ) : items.length ? (
      <div className="recommendation-list">
        {items.slice(0, 3).map((item) => {
          const enrolled = isEnrolled(item.code, item.course_id);
          const isBusy = enrollingId === item.course_id;
          const isNotOffered = item.availability_snapshot?.status === 'not_offered';
          const isFull = !isNotOffered && (
            item.availability_snapshot?.status === 'seats_full' ||
            ((item.availability_snapshot?.seats_total ?? 0) > 0 &&
              (item.availability_snapshot?.seats_taken ?? 0) >= (item.availability_snapshot?.seats_total ?? 0))
          );
          const inPlan = plannedIds.includes(item.course_id);
          const fitBoost = Math.max(3, Math.round(item.score * 12));
          return (
            <article className="recommendation-row" key={item.course_id}>
              <div className="recommendation-rank tabular-nums">{Math.round(item.score * 100)}</div>
              <div className="recommendation-main">
                <div className="recommendation-title">
                  <div>
                    <span className="font-mono">{item.code ?? 'ELECTIVE'}</span>
                    <h2>{item.title}</h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-[#4CB034]/12 border border-[#4CB034]/25 px-2.5 py-0.5 text-[0.72rem] font-semibold text-[#338221] dark:text-[#4CB034] tabular-nums">
                      +{fitBoost}% fit
                    </span>
                    {item.counselor_override && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#4CB034]/12 border border-[#4CB034]/25 px-2.5 py-0.5 text-[0.72rem] font-semibold text-[#338221] dark:text-[#4CB034]">
                        <Check size={12} />
                        {item.counselor_override === 'modify' ? 'Modified by counselor' : 'Approved by counselor'}
                      </span>
                    )}
                  </div>
                </div>
                <p>{item.explanation?.why_text ?? 'A relevant course for your current learning path.'}</p>
                {item.explanation?.matched_keywords?.length ? (
                  <div className="matched-skills">
                    {item.explanation.matched_keywords.map((skill) => (
                      <span key={skill}>{skill}</span>
                    ))}
                  </div>
                ) : null}
                <div className="recommendation-actions" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <span className={`status-pill ${item.availability_snapshot?.status === 'offered' ? '' : 'revoked'}`}>
                    {item.availability_snapshot?.status ?? 'Offered'}
                  </span>
                  <button
                    type="button"
                    className={inPlan ? 'button-primary compact' : 'button-secondary compact'}
                    onClick={() =>
                      setPlannedIds((prev) =>
                        prev.includes(item.course_id)
                          ? prev.filter((id) => id !== item.course_id)
                          : [...prev, item.course_id]
                      )
                    }
                  >
                    {inPlan ? 'In Semester Plan ✓' : '+ Add to Semester Plan'}
                  </button>

                  {enrolled ? (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[0.8rem] font-bold text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300">
                        <Check size={13} /> Enrolled
                      </span>
                      <button
                        className="button-secondary compact !border-red-300 !text-red-700 dark:!border-red-500/40 dark:!text-red-300"
                        style={{ fontSize: '0.75rem', padding: '2px 8px' }}
                        disabled={isBusy}
                        onClick={() => void handleDrop({ course_id: item.course_id, code: item.code, title: item.title })}
                      >
                        Drop
                      </button>
                    </div>
                  ) : isNotOffered ? (
                    <button className="button-secondary compact" disabled>
                      Not offered
                    </button>
                  ) : isFull ? (
                    waitlists[item.course_id] ? (
                      <button
                        className="button-secondary compact"
                        disabled={isBusy}
                        onClick={() => void handleLeaveWaitlist(item.course_id, item.code ?? '')}
                      >
                        Waitlisted (#{waitlists[item.course_id]?.position}) · Leave
                      </button>
                    ) : (
                      <button
                        className="button-secondary compact"
                        disabled={isBusy}
                        onClick={() => void handleJoinWaitlist(item.course_id, item.code ?? '')}
                      >
                        {isBusy ? 'Joining…' : 'Join Waitlist'}
                      </button>
                    )
                  ) : (
                    <button
                      className="button-primary compact"
                      style={{
                        background: '#047857',
                        borderColor: '#047857',
                        color: '#ffffff',
                        fontWeight: 600,
                        padding: '4px 12px',
                        fontSize: '0.82rem',
                      }}
                      disabled={isBusy}
                      onClick={() => void handleEnroll(item)}
                    >
                      {isBusy ? 'Enrolling…' : 'Enroll in course'}
                    </button>
                  )}

                  {item.availability_snapshot?.status !== 'offered' && (
                    <button className="button-secondary compact" onClick={() => void findAlternatives(item.course_id)}>
                      External alternatives
                    </button>
                  )}
                </div>
                {alternatives[item.course_id] && (
                  <div className="alternative-list">
                    {alternatives[item.course_id]?.items.map((course) => (
                      <a key={`${course.provider}-${course.title}`} href={course.url} target="_blank" rel="noreferrer">
                        {course.title} <span>{course.provider}</span>
                      </a>
                    ))}
                    {Object.entries(alternatives[item.course_id]?.links ?? {}).map(([provider, url]) => (
                      <a key={provider} href={url} target="_blank" rel="noreferrer">
                        Search {provider} <ArrowRight size={13} />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    ) : (
      <div className="market-empty">
        <strong>No current recommendations</strong>
        <span>Generate a skill-gap report first, then rank suitable electives.</span>
        <Link className="text-link" to="/career">
          View career paths <ArrowRight size={14} />
        </Link>
      </div>
    )}

    {semesterCatalog && semesterCatalog.items.length > 0 && (
      <section className="student-section" style={{ marginTop: '1.5rem' }}>
        <div className="section-heading">
          <div>
            <h2>Current Semester Courses (All Departments)</h2>
            <p>
              {semesterCatalog.current_semester
                ? `Courses available for Semester ${semesterCatalog.current_semester} across all departments.`
                : 'Available courses across all departments.'}
            </p>
          </div>
          <select
            aria-label="Filter by department"
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            style={{ fontSize: '0.84rem', padding: '5px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
          >
            <option value="">All Departments</option>
            {(semesterCatalog.departments ?? []).map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
        <div className="table-wrap" style={{ marginTop: '0.75rem' }}>
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Course</th>
                <th>Department</th>
                <th>Semester</th>
                <th>Seats</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {(semesterCatalog.items ?? [])
                .filter((c) => !selectedDept || c.department === selectedDept)
                .map((c) => {
                  const isEnrolled = enrolledCourses.some((e) => e.course_id === c.course_id || e.course_code === c.code);
                  const isNotOff = c.status === 'not_offered';
                  const isRowFull = !isNotOff && (c.status === 'seats_full' || (c.seats_total > 0 && c.seats_taken >= c.seats_total));
                  const isBusy = enrollingId === c.course_id;
                  return (
                    <tr key={c.course_id}>
                      <td><strong>{c.code}</strong></td>
                      <td>{c.title}</td>
                      <td>{c.department}</td>
                      <td>{c.semester_offered?.length ? `Sem ${c.semester_offered.join(', ')}` : 'All Sem'}</td>
                      <td className="tabular-nums">{c.seats_taken ?? 0} / {c.seats_total ?? 40}</td>
                      <td><span className={`status-pill ${c.status}`}>{c.status.replace('_', ' ')}</span></td>
                      <td>
                        {isEnrolled ? (
                          <span className="text-xs font-semibold" style={{ color: '#047857' }}>Enrolled</span>
                        ) : isNotOff ? (
                          <button className="button-secondary compact" disabled>Not offered</button>
                        ) : isRowFull ? (
                          waitlists[c.course_id] ? (
                            <button className="button-secondary compact" disabled={isBusy} onClick={() => void handleLeaveWaitlist(c.course_id, c.code)}>
                              Waitlisted (#{waitlists[c.course_id]?.position}) · Leave
                            </button>
                          ) : (
                            <button className="button-secondary compact" disabled={isBusy} onClick={() => void handleJoinWaitlist(c.course_id, c.code)}>
                              Join Waitlist
                            </button>
                          )
                        ) : (
                          <button
                            className="button-primary compact"
                            disabled={isBusy}
                            onClick={() => void handleEnroll({ course_id: c.course_id, code: c.code, title: c.title, score: 0 })}
                          >
                            {isBusy ? 'Enrolling…' : 'Enroll'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>
    )}
    </> : (
      <section className="student-section">
        <div className="section-heading" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h2>External Scraped Courses (Outside University Electives)</h2>
            <p>
              {onlineMatchedTerms.length > 0 && onlineMode === 'matched'
                ? `Matched to your skill gaps & interests: ${onlineMatchedTerms.slice(0, 5).join(', ')}`
                : 'Browse all live courses harvested by the NexCareer scraper from Coursera & Udemy.'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className={onlineMode === 'matched' ? 'button-primary compact' : 'button-secondary compact'}
              onClick={() => {
                setOnlineMode('matched');
                loadOnlineCourses({ mode: 'matched' });
              }}
            >
              Matched to My Gaps
            </button>
            <button
              type="button"
              className={onlineMode === 'all' ? 'button-primary compact' : 'button-secondary compact'}
              onClick={() => {
                setOnlineMode('all');
                loadOnlineCourses({ mode: 'all' });
              }}
            >
              Browse All Scraped ({onlineTotal || onlineCourses.length})
            </button>
          </div>
        </div>

        {/* Provider Filter Pills + Search */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.85rem', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            {[
              { key: 'all', label: `All (${onlineTotal || onlineCourses.length})` },
              { key: 'coursera', label: `Coursera (${onlineProvidersCount.coursera ?? 0})` },
              { key: 'udemy', label: `Udemy (${onlineProvidersCount.udemy ?? 0})` },
            ].map((p) => (
              <button
                key={p.key}
                type="button"
                className={onlineProvider === p.key ? 'button-primary compact' : 'button-secondary compact'}
                onClick={() => {
                  setOnlineProvider(p.key);
                  loadOnlineCourses({ provider: p.key });
                }}
              >
                {p.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadOnlineCourses({ q: onlineQuery });
            }}
            style={{ display: 'flex', gap: '0.5rem', flex: '1 1 240px', maxWidth: '360px' }}
          >
            <input
              type="text"
              placeholder="Search scraped courses by title or skill..."
              value={onlineQuery}
              onChange={(e) => setOnlineQuery(e.target.value)}
              style={{ flex: 1, minHeight: '36px', padding: '0 10px' }}
            />
            <button type="submit" className="button-secondary compact">
              Search
            </button>
          </form>
        </div>

        {onlineLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="p-4 rounded-lg border border-[#E2E6EC] dark:border-[#1E293B] space-y-2">
                <div className="sp-skeleton h-4 w-20" />
                <div className="sp-skeleton h-5 w-full" />
                <div className="sp-skeleton h-3 w-3/4" />
              </div>
            ))}
          </div>
        ) : onlineCourses.length === 0 ? (
          <div className="p-6 text-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700">
            <strong className="block text-sm mb-1">No scraped online courses found</strong>
            <p className="text-xs opacity-80 m-0">
              Try clearing your search filter, switching to &ldquo;Browse All Scraped&rdquo;, or ask Super Admin to run the Coursera / Udemy scraper.
            </p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.85rem' }}>
            {onlineCourses.map((oc) => {
              const provLower = (oc.provider || '').toLowerCase();
              const providerBadgeClass =
                provLower === 'coursera'
                  ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
                  : provLower === 'udemy'
                    ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200';
              return (
                <a
                  key={oc.id || oc.url}
                  href={oc.url}
                  target="_blank"
                  rel="noreferrer"
                  className="p-4 rounded-xl border border-[#E2E6EC] dark:border-[#1E293B] bg-white dark:bg-[#161E2E] hover:border-[#2563EB] transition-colors flex flex-col justify-between gap-3 no-underline"
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-[0.72rem] font-bold uppercase ${providerBadgeClass}`}>
                        {oc.provider || 'Online'}
                      </span>
                      {oc.rating ? (
                        <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                          ★ {oc.rating.toFixed(1)}
                        </span>
                      ) : null}
                    </div>
                    <strong className="block text-[0.95rem] leading-snug text-[#0B1F33] dark:text-[#F8FAFC]">
                      {oc.title}
                    </strong>
                    {oc.description && (
                      <p className="mt-1.5 mb-0 text-[0.78rem] leading-relaxed text-[#52606D] dark:text-[#CBD5E1] line-clamp-2">
                        {oc.description}
                      </p>
                    )}
                    {oc.matched_skills && oc.matched_skills.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {oc.matched_skills.map((ms) => (
                          <span
                            key={ms}
                            className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[0.7rem] font-semibold text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300"
                          >
                            Covers gap: {ms}
                          </span>
                        ))}
                      </div>
                    )}
                    {oc.skills && oc.skills.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {oc.skills.slice(0, 4).map((sk) => (
                          <span
                            key={sk}
                            className="inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[0.7rem] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          >
                            {sk}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <span className="text-link text-xs font-semibold" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    Open external course <ArrowRight size={12} />
                  </span>
                </a>
              );
            })}
          </div>
        )}
      </section>
    )}
  </StudentShell>;
}

type AvailableAssessment = { _id: { skill_id: string; type: 'mcq' | 'coding' }; count: number };
type AssessmentQuestion = { id: string; stem: string; type: 'mcq' | 'coding'; options?: string[]; coding?: { starter_code?: string; language?: string } };
type ActiveAssessment = { id: string; skill_id: string; type: 'mcq' | 'coding'; expires_at: string; questions: AssessmentQuestion[] };

export function StudentAssessmentsPage() {
  const user = useAuthStore((state) => state.user);
  const [available, setAvailable] = useState<AvailableAssessment[]>([]);
  const [skillNames, setSkillNames] = useState<Record<string, string>>({});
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
      api.get('/skills?page_size=200').then(({ data }) => {
        const map: Record<string, string> = {};
        for (const s of data.items ?? []) {
          const sId = String(s.id ?? s._id ?? '');
          if (sId) map[sId] = s.name;
          if (s.slug) map[s.slug] = s.name;
        }
        setSkillNames(map);
      }),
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
    const expiresMs = assessment.expires_at
      ? Date.parse(assessment.expires_at.endsWith('Z') || assessment.expires_at.includes('+') ? assessment.expires_at : `${assessment.expires_at}Z`)
      : Date.now() + 1800000;
    const update = () => setSecondsLeft(Math.max(0, Math.floor((expiresMs - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [assessment, result]);
  if (!user) return <Navigate to="/login" replace />;

  async function start(targetSkillId?: string, targetType?: 'mcq' | 'coding') {
    const activeSkill = targetSkillId || skillId;
    const activeType = targetType || type;
    setBusy(true); setError(''); setResult(null); setAnswers({});
    try {
      const { data } = await api.post('/assessments/start', { skill_id: activeSkill, type: activeType });
      setAssessment(data);
    } catch (err: unknown) {
      const apiErr = err as { response?: { status?: number; data?: { message?: string; detail?: string } } };
      const errMsg = apiErr?.response?.data?.message || apiErr?.response?.data?.detail || '';
      if (apiErr?.response?.status === 409 && /feedback/i.test(errMsg)) {
        try {
          const { data: hist } = await api.get('/assessments/history');
          const latestAttempt = (hist.items ?? []).find(
            (item: Record<string, unknown>) => String(item.skill_id) === activeSkill && item.status === 'graded'
          );
          if (latestAttempt) {
            const attemptId = String(latestAttempt.id || latestAttempt._id);
            const { data: resData } = await api.get(`/assessments/${attemptId}/result`);
            setResult(resData);
            const { data: retryData } = await api.post('/assessments/start', { skill_id: activeSkill, type: activeType });
            setAssessment(retryData);
            setBusy(false);
            return;
          }
        } catch (retryErr: unknown) {
          const retryApiErr = retryErr as { response?: { data?: { message?: string } } };
          setError(retryApiErr?.response?.data?.message || errMsg || 'Please view your previous assessment feedback before retaking.');
          setBusy(false);
          return;
        }
      }
      setError(errMsg || 'An assessment cannot start yet. Try again.');
    }
    finally { setBusy(false); }
  }

  async function viewFeedback(attemptId: string) {
    setBusy(true); setError('');
    try {
      const { data } = await api.get(`/assessments/${attemptId}/result`);
      setResult(data);
      void api.get('/assessments/history').then((res) => setHistory(res.data.items ?? []));
    } catch {
      setError('Could not load assessment feedback.');
    } finally {
      setBusy(false);
    }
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
      try {
        const { data: resData } = await api.get(`/assessments/${data.id || assessment.id}/result`);
        setResult(resData);
      } catch {
        setResult(data);
      }
      setAssessment(null);
      void api.get('/assessments/history').then((res) => setHistory(res.data.items ?? []));
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string; detail?: string } } };
      setError(apiErr?.response?.data?.message || apiErr?.response?.data?.detail || 'Assessment submission failed. Your saved responses remain available.');
    }
    finally { setBusy(false); }
  }

  const options = available.filter((item) => item._id.type === type);
  return <StudentShell active="assessments"><div className="student-heading"><div><h1>Assessments</h1><p>Practice simple coding exercises across languages or take multiple-choice evaluations.</p></div></div>
    {error && <div className="quality-banner warning-banner" role="alert">{error}</div>}
    {!assessment ? <div className="assessment-start student-section"><div className="assessment-selectors"><label>Assessment type<select value={type} onChange={(event) => setType(event.target.value as 'mcq' | 'coding')}><option value="mcq">Multiple choice</option><option value="coding">Coding (Simple level)</option></select></label><label>Skill / Language<select value={skillId} onChange={(event) => setSkillId(event.target.value)}>{options.map((item) => { const name = skillNames[item._id.skill_id] || item._id.skill_id; return <option key={item._id.skill_id} value={item._id.skill_id}>{name} · {item.count} questions</option>; })}</select></label><button className="button-primary" disabled={busy || !skillId} onClick={() => void start()}>{busy ? 'Starting…' : 'Start assessment'}</button></div>
      {result && <div className="assessment-result"><strong>{String(result.score ?? 'Grading in progress')}% score</strong><span>{result.threshold_met ? 'Proficiency target met! Skill verified by assessment.' : 'Review feedback before retaking this skill.'}</span>{Array.isArray((result.feedback as { weak_topics?: string[] } | undefined)?.weak_topics) && <p>Review: {((result.feedback as { weak_topics: string[] }).weak_topics).join(', ')}</p>}</div>}
      {history.length > 0 && <div className="assessment-history"><h2>Recent attempts</h2>{history.slice(0, 8).map((item, index) => { const skillDisplay = skillNames[String(item.skill_id)] || String(item.skill_id ?? 'Assessment'); const isInProgress = item.status === 'in_progress'; const isGraded = item.status === 'graded'; const attemptId = String(item.id ?? item._id ?? index); return <div className="snapshot-row" key={attemptId} style={{ alignItems: 'center' }}><div><span>{skillDisplay}</span><small style={{ marginLeft: '0.5rem', opacity: 0.75 }}>({String(item.type || 'mcq').toUpperCase()})</small></div><div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}><strong>{item.score == null ? String(item.status ?? 'in progress') : `${item.score}%`}</strong>{isInProgress && <button className="button-primary compact" style={{ padding: '0.2rem 0.6rem', fontSize: '0.75rem' }} disabled={busy} onClick={() => void start(String(item.skill_id), (item.type as 'mcq' | 'coding') || 'mcq')}>Resume</button>}{isGraded && <button className="button-secondary compact" style={{ padding: '0.2rem 0.6rem', fontSize: '0.75rem' }} disabled={busy} onClick={() => void viewFeedback(attemptId)}>View feedback</button>}</div></div>; })}</div>}
    </div> : <section className="student-section assessment-session"><div className="assessment-toolbar"><strong>{assessment.type === 'mcq' ? 'Multiple choice' : 'Coding'} assessment ({skillNames[assessment.skill_id] || assessment.skill_id})</strong><span className={secondsLeft < 60 ? 'timer-critical' : ''}>{Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}</span></div>
      {assessment.questions.map((question, index) => <article className="assessment-question" key={question.id}><h2><span>{String(index + 1).padStart(2, '0')}</span>{question.stem}</h2>{question.type === 'mcq' ? <div className="assessment-options">{question.options?.map((option, optionIndex) => <label key={optionIndex}><input type="radio" name={question.id} checked={answers[question.id] === optionIndex} onChange={() => void saveAnswer(question.id, optionIndex)} />{option}</label>)}</div> : <label className="student-textarea"><span className="role-chip" style={{ marginBottom: '0.5rem', display: 'inline-block' }}>Language: {question.coding?.language?.toUpperCase() ?? 'PYTHON'}</span><textarea rows={12} spellCheck={false} value={String(answers[question.id] ?? question.coding?.starter_code ?? '')} onChange={(event) => void saveAnswer(question.id, event.target.value)} /></label>}</article>)}
      <div className="assessment-submit"><button className="button-secondary" onClick={() => setAssessment(null)}>Save and leave</button><button className="button-primary" disabled={busy} onClick={() => void submit()}>{busy ? 'Submitting…' : 'Submit answers'}</button></div>
    </section>}
  </StudentShell>;
}

type CounselorCollaborationItem = {
  note_id: string;
  id: string;
  task: string;
  completed: boolean;
  priority?: string;
  note_tag?: string;
};

type CounselingMeeting = {
  id?: string;
  _id?: string;
  title: string;
  scheduled_at: string;
  duration_min: number;
  meeting_type: 'in_person' | 'virtual';
  location_or_url: string;
  status: 'requested' | 'scheduled' | 'completed' | 'cancelled';
  agenda?: string;
  counselor_name?: string;
};

export function StudentCounselingPage() {
  const user = useAuthStore((state) => state.user);
  const [counselor, setCounselor] = useState<{ id?: string; name: string; email: string } | null>(null);
  const [actionItems, setActionItems] = useState<CounselorCollaborationItem[]>([]);
  const [notes, setNotes] = useState<{ id: string; body: string; tags?: string[]; created_at: string }[]>([]);
  const [meetings, setMeetings] = useState<CounselingMeeting[]>([]);
  const [endorsedElectives, setEndorsedElectives] = useState<
    { course_id: string; code?: string; title: string; action: string; note?: string; score?: number }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Request Meeting Modal State
  const [showModal, setShowModal] = useState(false);
  const [reqTitle, setReqTitle] = useState('Academic & Career Guidance');
  const [reqDate, setReqDate] = useState('');
  const [reqTime, setReqTime] = useState('11:00');
  const [reqMode, setReqMode] = useState<'in_person' | 'virtual'>('in_person');
  const [reqAgenda, setReqAgenda] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadOverview();
  }, []);

  function loadOverview() {
    setLoading(true);
    api.get('/student/counseling/overview')
      .then(({ data }) => {
        setCounselor(data.counselor);
        setActionItems(data.action_items ?? []);
        setNotes(data.notes ?? []);
        setEndorsedElectives(data.endorsed_electives ?? []);
        setMeetings(data.meetings ?? []);
      })
      .catch(() => setError('Could not load counseling overview.'))
      .finally(() => setLoading(false));
  }

  if (!user) return <Navigate to="/login" replace />;

  async function toggleAction(item: CounselorCollaborationItem) {
    try {
      await api.post('/student/counseling/toggle-action', {
        note_id: item.note_id,
        action_item_id: item.id,
        completed: !item.completed,
      });
      setActionItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, completed: !i.completed } : i))
      );
    } catch {
      toast.error('Could not update task status.');
    }
  }

  async function submitMeetingRequest() {
    if (!reqDate || !reqTime) {
      toast.error('Please select date and time.');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/student/counseling/request-meeting', {
        title: reqTitle,
        preferred_date: reqDate,
        preferred_time: reqTime,
        meeting_type: reqMode,
        agenda: reqAgenda,
      });
      setShowModal(false);
      setReqAgenda('');
      setSuccess('Meeting request submitted to your counselor.');
      setTimeout(() => setSuccess(''), 4000);
      loadOverview();
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } } };
      toast.error(apiErr?.response?.data?.message || 'Could not submit meeting request.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <StudentShell active="counseling">
      <div className="student-heading" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1>Academic &amp; Career Counseling</h1>
          <p>Review personalized advice, track assigned action items, and book 1-on-1 sessions.</p>
        </div>
        <button
          className="button-primary compact"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
          onClick={() => setShowModal(true)}
        >
          <Calendar size={15} /> Request 1-on-1 Session
        </button>
      </div>

      {error && <div className="quality-banner warning-banner" role="alert">{error}</div>}
      {success && <div className="quality-banner" style={{ borderColor: '#10b981', color: '#047857' }}>{success}</div>}

      {/* Counselor Contact Banner */}
      <div className="student-section flex justify-between items-center gap-4">
        <div>
          <span className="text-[0.75rem] font-semibold uppercase tracking-wider text-[#829AB1] dark:text-[#64748B]">Assigned Academic Counselor</span>
          <h3 className="mt-0.5 mb-0 text-[1.125rem] font-bold text-[#0B1F33] dark:text-[#F1F5F9]">{counselor?.name || 'Academic Advisor Assigned'}</h3>
          <p className="m-0 text-[0.85rem] text-[#52606D] dark:text-[#94A3B8]">{counselor?.email || 'Support is active for your department & batch.'}</p>
        </div>
        <button className="button-secondary compact" onClick={() => setShowModal(true)}>
          Book appointment
        </button>
      </div>

      {loading ? (
        <div className="student-loading" aria-label="Loading counseling" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mt-4">
          {/* Action Items Checklist */}
          <div className="student-section" style={{ margin: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <ListTodo size={16} className="text-[#4CB034]" />
                <h3 className="m-0 text-[1.05rem] font-semibold">Assigned Action Items</h3>
              </div>
              <span className="role-chip tabular-nums">
                {actionItems.filter((i) => i.completed).length} / {actionItems.length} Completed
              </span>
            </div>

            {actionItems.length === 0 ? (
              <p className="section-caption">No outstanding action items assigned yet. Follow your course recommendations!</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {actionItems.map((item) => (
                  <label
                    key={item.id}
                    className="flex items-start gap-2.5 px-3 py-2 rounded-[8px] border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      style={{ marginTop: '3px' }}
                      checked={item.completed}
                      onChange={() => void toggleAction(item)}
                    />
                    <div style={{ flex: 1 }}>
                      <span
                        className={`text-[0.88rem] ${
                          item.completed
                            ? 'line-through text-[#829AB1] dark:text-[#64748B]'
                            : 'text-[#0B1F33] dark:text-[#F1F5F9]'
                        }`}
                      >
                        {item.task}
                      </span>
                      {item.note_tag && (
                        <span className="block text-[0.72rem] text-[#52606D] dark:text-[#94A3B8] mt-0.5">
                          #{item.note_tag}
                        </span>
                      )}
                    </div>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Upcoming Counseling Sessions */}
          <div className="student-section" style={{ margin: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Calendar size={16} className="text-[#0F4C81] dark:text-[#60A5FA]" />
                <h3 className="m-0 text-[1.05rem] font-semibold">Counseling Sessions</h3>
              </div>
              <span className="role-chip tabular-nums">{meetings.length} Scheduled</span>
            </div>

            {meetings.length === 0 ? (
              <p className="section-caption">No upcoming sessions. Click &quot;Request 1-on-1 Session&quot; to book with your advisor.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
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
                      <div style={{ fontSize: '0.8rem', opacity: 0.85, display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                          <Clock size={12} /> {new Date(m.scheduled_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })} ({m.duration_min}m)
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                          {m.meeting_type === 'virtual' ? <Video size={12} /> : <MapPin size={12} />} {m.location_or_url}
                        </span>
                      </div>
                      {m.agenda && <p className="mt-0.5 text-[0.78rem] text-slate-500 dark:text-slate-300">Agenda: {m.agenda}</p>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Counselor-Endorsed Electives */}
      {endorsedElectives.length > 0 && (
        <div className="student-section" style={{ marginTop: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <h3 style={{ margin: 0 }}>Counselor-Endorsed Electives</h3>
              <p className="section-caption" style={{ margin: 0 }}>
                Courses reviewed and approved by your academic advisor.
              </p>
            </div>
            <Link className="button-primary compact" to="/recommendations">
              View &amp; Enroll <ArrowRight size={14} />
            </Link>
          </div>
          <div className="space-y-2">
            {endorsedElectives.map((ec) => (
              <div
                key={ec.course_id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] px-3.5 py-2.5"
              >
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <strong className="text-[0.9rem] text-[#0B1F33] dark:text-[#F1F5F9]">
                      {ec.code ? `${ec.code} · ` : ''}{ec.title}
                    </strong>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#4CB034]/12 border border-[#4CB034]/25 px-2.5 py-0.5 text-[0.72rem] font-semibold text-[#338221] dark:text-[#4CB034]">
                      <Check size={12} /> Approved by Advisor
                    </span>
                  </div>
                  {ec.note && (
                    <p className="m-0 mt-1 text-[0.78rem] text-[#52606D] dark:text-[#94A3B8]">
                      {ec.note}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Shared Counselor Advice Feed */}
      <div className="student-section" style={{ marginTop: '1.25rem' }}>
        <h3 style={{ marginBottom: '0.75rem' }}>Counselor Advice & Guidance Feed</h3>
        {notes.length === 0 ? (
          <p className="section-caption">No shared guidance notes yet. Notes posted by your counselor will appear here.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {notes.map((n) => (
              <article
                key={n.id}
                className="rounded-[8px] border border-[#E2E6EC] dark:border-[#1E293B] border-l-[3px] border-l-[#4CB034] bg-[#FAF9F6] dark:bg-[#0B0F17] p-4"
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <span className="text-[0.75rem] font-semibold text-[#338221] dark:text-[#4CB034]">
                    Advice from Counselor
                  </span>
                  <span className="text-[0.72rem] text-[#829AB1] dark:text-[#64748B] tabular-nums">
                    {new Date(n.created_at).toLocaleDateString()}
                  </span>
                </div>
                <p className="m-0 text-[0.9rem] leading-relaxed text-[#0B1F33] dark:text-[#F1F5F9] whitespace-pre-line">
                  {n.body
                    .replace(/\b[0-9a-fA-F]{24}\b/g, 'Competency Skill')
                    .split(/(\[CRITICAL RISK\]|\[AT RISK\]|\*\*.*?\*\*)/g)
                    .map((part, idx) => {
                      if (part === '[CRITICAL RISK]' || part === '[AT RISK]') {
                        return (
                          <span
                            key={idx}
                            className="inline-flex items-center rounded px-1.5 py-0.5 text-[0.6875rem] font-bold uppercase bg-[#DC2626]/12 text-[#DC2626] dark:bg-[#EF4444]/20 dark:text-[#F87171] mr-1"
                          >
                            {part.replace(/[[\]]/g, '')}
                          </span>
                        );
                      }
                      if (part.startsWith('**') && part.endsWith('**')) {
                        return <strong key={idx}>{part.slice(2, -2)}</strong>;
                      }
                      return <span key={idx}>{part}</span>;
                    })}
                </p>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Request Session Modal */}
      {showModal && (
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
            className="bg-white dark:bg-[#111722] border border-[#E2E6EC] dark:border-[#1E293B] text-[#0B1F33] dark:text-[#F1F5F9] rounded-[10px] max-w-[460px] w-full p-6 shadow-2xl"
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Calendar size={18} className="text-[#0F4C81] dark:text-[#60A5FA]" />
                <h3 className="m-0 text-[1.1rem] font-semibold">Request a Counseling Session</h3>
              </div>
              <button className="icon-button" style={{ border: 'none', background: 'transparent' }} onClick={() => setShowModal(false)}>
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.85rem' }}>
              <label>
                Topic
                <input
                  type="text"
                  style={{ width: '100%', padding: '6px 10px', marginTop: '3px', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                  value={reqTitle}
                  onChange={(e) => setReqTitle(e.target.value)}
                />
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                <label>
                  Preferred Date
                  <input
                    type="date"
                    style={{ width: '100%', padding: '6px 10px', marginTop: '3px', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                    value={reqDate}
                    onChange={(e) => setReqDate(e.target.value)}
                  />
                </label>
                <label>
                  Preferred Time
                  <input
                    type="time"
                    style={{ width: '100%', padding: '6px 10px', marginTop: '3px', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                    value={reqTime}
                    onChange={(e) => setReqTime(e.target.value)}
                  />
                </label>
              </div>

              <label>
                Mode
                <select
                  style={{ width: '100%', padding: '6px 10px', marginTop: '3px', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                  value={reqMode}
                  onChange={(e) => setReqMode(e.target.value as 'in_person' | 'virtual')}
                >
                  <option value="in_person">In-Person (Counselor Office)</option>
                  <option value="virtual">Virtual (Video Call)</option>
                </select>
              </label>

              <label>
                What would you like to discuss?
                <textarea
                  rows={2}
                  style={{ width: '100%', padding: '6px 10px', marginTop: '3px', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                  value={reqAgenda}
                  onChange={(e) => setReqAgenda(e.target.value)}
                  placeholder="Need advice on semester electives and full-stack skill roadmap…"
                />
              </label>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button className="button-secondary" onClick={() => setShowModal(false)} disabled={submitting}>
                  Cancel
                </button>
                <button className="button-primary" onClick={() => void submitMeetingRequest()} disabled={submitting}>
                  {submitting ? 'Submitting…' : 'Submit Request'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </StudentShell>
  );
}

const CAREER_TITLES: Record<string, string> = {
  '6ac51bda06ee585d74ccda0f': 'Software Engineer',
  'software-engineer': 'Software Engineer',
  'software_engineer': 'Software Engineer',
  '6ac51bda06ee585d74ccda10': 'Data Scientist',
  'data-scientist': 'Data Scientist',
  'data_scientist': 'Data Scientist',
  '6ac51bda06ee585d74ccda11': 'AI/ML Engineer',
  'ai-ml-engineer': 'AI/ML Engineer',
  'ai_ml_engineer': 'AI/ML Engineer',
  '6ac51bda06ee585d74ccda12': 'Cybersecurity Analyst',
  'cybersecurity-analyst': 'Cybersecurity Analyst',
  'cybersecurity_analyst': 'Cybersecurity Analyst',
  '6ac51bda06ee585d74ccda13': 'Cloud/DevOps Engineer',
  'cloud-devops-engineer': 'Cloud/DevOps Engineer',
  'cloud_devops_engineer': 'Cloud/DevOps Engineer',
  '6ac51bda06ee585d74ccda14': 'Product Manager',
  'product-manager': 'Product Manager',
  'product_manager': 'Product Manager',
  '6ac51bda06ee585d74ccda15': 'UX Designer',
  'ux-designer': 'UX Designer',
  'ux_designer': 'UX Designer',
  '6ac51bda06ee585d74ccda16': 'Business Analyst',
  'business-analyst': 'Business Analyst',
  'business_analyst': 'Business Analyst',
  '6ac51bda06ee585d74ccda17': 'Database Administrator',
  'database-administrator': 'Database Administrator',
  'database_administrator': 'Database Administrator',
  '6ac51bda06ee585d74ccda18': 'Network Engineer',
  'network-engineer': 'Network Engineer',
  'network_engineer': 'Network Engineer',
  '6ac67720e17a95276d5d3324': 'Full Stack Developer',
  'full-stack-developer': 'Full Stack Developer',
  'full_stack_developer': 'Full Stack Developer',
  '6ac67720e17a95276d5d3325': 'Frontend Developer',
  'frontend-developer': 'Frontend Developer',
  'frontend_developer': 'Frontend Developer',
  '6ac67720e17a95276d5d3326': 'Backend Developer',
  'backend-developer': 'Backend Developer',
  'backend_developer': 'Backend Developer',
  '6ac67720e17a95276d5d3327': 'Mobile App Developer',
  'mobile-app-developer': 'Mobile App Developer',
  'mobile_app_developer': 'Mobile App Developer',
};

function formatCareer(value: string) {
  if (!value) return 'Career Path';
  if (CAREER_TITLES[value]) return CAREER_TITLES[value];
  if (CAREER_TITLES[value.toLowerCase()]) return CAREER_TITLES[value.toLowerCase()];
  if (/^[0-9a-fA-F]{24}$/.test(value)) return 'Career Path';
  return value.split(/[_-]+/).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}
function humanize(value: string) { return value.replace(/^(domain_gpa_|course_count_|interest_|skill_)/, '').split(/[_-]+/).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' '); }