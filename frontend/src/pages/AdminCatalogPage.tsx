import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { BookOpen, GraduationCap, LogOut, Plus, Tags, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client';
import { useAuthStore } from '../store/authStore';

type Course = { id: string; code: string; title: string; department: string; status: string; seats_total: number; seats_taken: number };
type Domain = { id: string; name: string; slug: string; description: string };
type Skill = { id: string; name: string; slug: string; category: string; domain_id: string };

export function AdminCatalogPage() {
  const user = useAuthStore((state) => state.user);
  const clearSession = useAuthStore((state) => state.clearSession);
  const [tab, setTab] = useState<'courses' | 'taxonomy'>('courses');
  const [courses, setCourses] = useState<Course[]>([]);
  const [domains, setDomains] = useState<Domain[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [form, setForm] = useState({ code: '', title: '', department: 'Computer Science', credit_hours: 3, seats_total: 40 });
  const [domainForm, setDomainForm] = useState({ name: '', slug: '', description: '' });
  const [skillForm, setSkillForm] = useState({ name: '', slug: '', domain_id: '', category: 'technical' });

  const loadCourses = useCallback(async () => {
    try { setCourses((await api.get('/admin/courses?page=1&page_size=100')).data.items); }
    catch { toast.error('Courses could not be loaded.'); }
  }, []);
  const loadTaxonomy = useCallback(async () => {
    try {
      const [domainResponse, skillResponse] = await Promise.all([
        api.get('/admin/domains?page=1&page_size=100'),
        api.get('/admin/skills?page=1&page_size=100'),
      ]);
      setDomains(domainResponse.data.items);
      setSkills(skillResponse.data.items);
    } catch { toast.error('Taxonomy could not be loaded.'); }
  }, []);

  useEffect(() => { void loadCourses(); void loadTaxonomy(); }, [loadCourses, loadTaxonomy]);
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin' && user.role !== 'super_admin') return <Navigate to="/dashboard" replace />;

  async function createCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.post('/admin/courses', { ...form, description: '', status: 'offered', seats_taken: 0, semester_offered: [], prerequisites: [], domain_ids: [], skill_ids: [] });
      setForm({ ...form, code: '', title: '' });
      await loadCourses();
      toast.success('Course added to the catalog.');
    } catch { toast.error('Course could not be added. Check the course code and fields.'); }
  }

  async function createDomain(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.post('/admin/domains', domainForm);
      setDomainForm({ name: '', slug: '', description: '' });
      await loadTaxonomy();
    } catch { toast.error('Domain could not be added.'); }
  }

  async function createSkill(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.post('/admin/skills', { ...skillForm, aliases: [], is_active: true });
      setSkillForm({ ...skillForm, name: '', slug: '' });
      await loadTaxonomy();
    } catch { toast.error('Skill could not be added.'); }
  }

  async function updateAvailability(course: Course) {
    const full = course.status !== 'seats_full';
    try {
      await api.patch(`/admin/courses/${course.id}/availability`, {
        status: full ? 'seats_full' : 'offered',
        seats_total: course.seats_total,
        seats_taken: full ? course.seats_total : Math.min(course.seats_taken, Math.max(0, course.seats_total - 1)),
      });
      await loadCourses();
    } catch { toast.error('Availability could not be changed.'); }
  }

  async function deleteCourse(course: Course) {
    try { await api.delete(`/admin/courses/${course.id}`); await loadCourses(); }
    catch { toast.error('Course could not be removed.'); }
  }

  return (
    <main className="admin-shell">
      <header className="admin-header">
        <div className="brand-lockup"><span className="brand-mark">N</span><span>NexCareer</span><span className="crumb">ADMIN / CATALOG</span></div>
        <nav className="admin-nav"><Link to="/admin/access">Access</Link><Link to="/admin/syllabi">Syllabi</Link><button className="icon-button" onClick={() => clearSession()} aria-label="Sign out" title="Sign out"><LogOut size={18} /></button></nav>
      </header>
      <section className="admin-content">
        <div className="page-heading"><div><p className="eyebrow">ACADEMIC DATA</p><h1>Catalog &amp; taxonomy</h1></div><span className="role-chip"><GraduationCap size={15} /> {user.role.replace('_', ' ')}</span></div>
        <div className="segmented-tabs" role="tablist" aria-label="Catalog sections">
          <button role="tab" aria-selected={tab === 'courses'} onClick={() => setTab('courses')}><BookOpen size={15} /> Courses</button>
          <button role="tab" aria-selected={tab === 'taxonomy'} onClick={() => setTab('taxonomy')}><Tags size={15} /> Domains &amp; skills</button>
        </div>
        {tab === 'courses' ? <>
          <section className="content-section catalog-section">
            <div className="section-heading"><div><h2>University courses</h2><p>{courses.length} records</p></div><Link className="button-secondary" to="/admin/syllabi">Syllabus processing</Link></div>
            <form className="catalog-form" onSubmit={createCourse}>
              <input aria-label="Course code" placeholder="CS-401" required value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })} />
              <input aria-label="Course title" placeholder="Course title" required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
              <input aria-label="Credit hours" type="number" min={1} max={6} value={form.credit_hours} onChange={(event) => setForm({ ...form, credit_hours: Number(event.target.value) })} />
              <input aria-label="Seat capacity" type="number" min={0} value={form.seats_total} onChange={(event) => setForm({ ...form, seats_total: Number(event.target.value) })} />
              <button className="button-primary compact"><Plus size={15} /> Add course</button>
            </form>
            <div className="table-wrap"><table><thead><tr><th>Code</th><th>Course</th><th>Department</th><th>Seats</th><th>Availability</th><th /></tr></thead><tbody>
              {courses.map((course) => <tr key={course.id}><td>{course.code}</td><td>{course.title}</td><td>{course.department}</td><td>{course.seats_taken} / {course.seats_total}</td><td><button className={`status-pill ${course.status}`} onClick={() => void updateAvailability(course)}>{course.status.replace('_', ' ')}</button></td><td><button className="icon-button danger" aria-label={`Delete ${course.code}`} onClick={() => void deleteCourse(course)}><Trash2 size={15} /></button></td></tr>)}
              {courses.length === 0 && <tr><td colSpan={6} className="empty-cell">No courses in the catalog.</td></tr>}
            </tbody></table></div>
          </section>
        </> : <div className="taxonomy-grid">
          <section className="content-section"><div className="section-heading"><div><h2>Domains</h2><p>{domains.length} listed</p></div></div>
            <form className="taxonomy-form" onSubmit={createDomain}><input aria-label="Domain name" placeholder="Domain name" required value={domainForm.name} onChange={(event) => setDomainForm({ ...domainForm, name: event.target.value })} /><input aria-label="Domain slug" placeholder="domain-slug" required value={domainForm.slug} onChange={(event) => setDomainForm({ ...domainForm, slug: event.target.value.toLowerCase().replace(/\s+/g, '-') })} /><textarea aria-label="Domain description" placeholder="Description" value={domainForm.description} onChange={(event) => setDomainForm({ ...domainForm, description: event.target.value })} /><button className="button-primary compact"><Plus size={15} /> Add domain</button></form>
            <ul className="taxonomy-list">{domains.map((domain) => <li key={domain.id}><strong>{domain.name}</strong><span>{domain.slug}</span></li>)}</ul>
          </section>
          <section className="content-section"><div className="section-heading"><div><h2>Canonical skills</h2><p>{skills.length} listed</p></div></div>
            <form className="taxonomy-form" onSubmit={createSkill}><input aria-label="Skill name" placeholder="Skill name" required value={skillForm.name} onChange={(event) => setSkillForm({ ...skillForm, name: event.target.value })} /><input aria-label="Skill slug" placeholder="skill-slug" required value={skillForm.slug} onChange={(event) => setSkillForm({ ...skillForm, slug: event.target.value.toLowerCase().replace(/\s+/g, '-') })} /><select aria-label="Skill domain" required value={skillForm.domain_id} onChange={(event) => setSkillForm({ ...skillForm, domain_id: event.target.value })}><option value="">Choose domain</option>{domains.map((domain) => <option key={domain.id} value={domain.id}>{domain.name}</option>)}</select><select aria-label="Skill category" value={skillForm.category} onChange={(event) => setSkillForm({ ...skillForm, category: event.target.value })}><option value="technical">Technical</option><option value="soft">Soft</option><option value="tool">Tool</option></select><button className="button-primary compact"><Plus size={15} /> Add skill</button></form>
            <ul className="taxonomy-list">{skills.map((skill) => <li key={skill.id}><strong>{skill.name}</strong><span>{skill.category}</span></li>)}</ul>
          </section>
        </div>}
      </section>
      <footer className="global-footer">NexCareer provides guidance; it does not guarantee job placement or replace human counselors.</footer>
    </main>
  );
}

export function AdminSyllabiPage() {
  const user = useAuthStore((state) => state.user);
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [taskId, setTaskId] = useState('');
  const [taskStatus, setTaskStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.get('/admin/courses?page=1&page_size=100').then(({ data }) => setCourses(data.items)).catch(() => toast.error('Courses could not be loaded.')); }, []);
  useEffect(() => {
    if (!taskId) return undefined;
    const poll = () => api.get(`/tasks/${taskId}`).then(({ data }) => setTaskStatus(data.status)).catch(() => undefined);
    void poll();
    const timer = window.setInterval(() => void poll(), 2500);
    return () => window.clearInterval(timer);
  }, [taskId]);
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin' && user.role !== 'super_admin') return <Navigate to="/dashboard" replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!courseId || !file) return;
    const body = new FormData();
    body.append('file', file);
    setBusy(true);
    try {
      const { data } = await api.post(`/admin/courses/${courseId}/syllabus`, body, { headers: { 'Content-Type': 'multipart/form-data' } });
      setTaskId(data.task_id);
      setTaskStatus('queued');
      toast.success('Syllabus queued for parsing and indexing.');
    } catch { toast.error('Syllabus could not be uploaded.'); }
    finally { setBusy(false); }
  }

  return <main className="admin-shell"><header className="admin-header"><div className="brand-lockup"><span className="brand-mark">N</span><span>NexCareer</span><span className="crumb">ADMIN / SYLLABI</span></div><nav className="admin-nav"><Link to="/admin/courses">Catalog</Link><Link to="/admin/access">Access</Link></nav></header><section className="admin-content"><div className="page-heading"><div><p className="eyebrow">DOCUMENT PIPELINE</p><h1>Syllabus library</h1></div></div><section className="content-section syllabus-upload"><div className="section-heading"><div><h2>Upload a course syllabus</h2><p>PDF files up to 10 MB</p></div></div><form className="syllabus-form" onSubmit={submit}><label>Course<select required value={courseId} onChange={(event) => setCourseId(event.target.value)}><option value="">Select course</option>{courses.map((course) => <option key={course.id} value={course.id}>{course.code} · {course.title}</option>)}</select></label><label>PDF syllabus<input type="file" accept="application/pdf,.pdf" required onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></label><button className="button-primary" disabled={busy}>{busy ? 'Uploading…' : 'Upload & index'}</button></form>{taskId && <div className="task-state" role="status"><strong>{taskStatus || 'queued'}</strong><span>Task {taskId}</span></div>}</section></section><footer className="global-footer">NexCareer provides guidance; it does not guarantee job placement or replace human counselors.</footer></main>;
}