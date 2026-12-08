import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { BookOpen, CheckCircle2, Download, GraduationCap, Plus, Tags, Trash2, Users, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client';
import { useAuthStore } from '../store/authStore';
import { AdminShell } from '../components/AdminShell';

type Course = {
  id: string;
  code: string;
  title: string;
  department: string;
  domain?: string;
  domain_ids?: string[];
  status: string;
  seats_total: number;
  seats_taken: number;
  semester_offered?: number[];
  has_embedding?: boolean;
};
type Domain = { id: string; name: string; slug: string; description: string };
type Skill = { id: string; name: string; slug: string; category: string; domain_id: string };

function getErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'response' in err) {
    const res = (err as { response?: { data?: { message?: string; detail?: string; error?: { message?: string } } } }).response;
    if (res?.data?.message) return res.data.message;
    if (res?.data?.error?.message) return res.data.error.message;
    if (res?.data?.detail) return res.data.detail;
  }
  return fallback;
}

export function AdminCatalogPage() {
  const user = useAuthStore((state) => state.user);
  const [tab, setTab] = useState<'courses' | 'taxonomy'>('courses');
  const [courses, setCourses] = useState<Course[]>([]);
  const [domains, setDomains] = useState<Domain[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [form, setForm] = useState({
    code: '',
    title: '',
    department: 'Computer Science',
    domain_id: '',
    credit_hours: 3,
    seats_total: 40,
  });
  const [embedOnCreate, setEmbedOnCreate] = useState(false);
  const [domainForm, setDomainForm] = useState({ name: '', slug: '', description: '' });
  const [skillForm, setSkillForm] = useState({ name: '', slug: '', domain_id: '', category: 'technical' });
  const [rosterCourse, setRosterCourse] = useState<Course | null>(null);
  const [rosterStudents, setRosterStudents] = useState<Array<{
    id?: string;
    _id?: string;
    student_name?: string;
    roll_number?: string;
    student_email?: string;
    department?: string;
    batch?: string;
    semester?: number;
    enrolled_at?: string;
  }>>([]);
  const [loadingRoster, setLoadingRoster] = useState(false);

  async function openRoster(course: Course) {
    setRosterCourse(course);
    setLoadingRoster(true);
    try {
      const { data } = await api.get(`/admin/courses/${course.id}/enrollments`);
      setRosterStudents(data.students ?? []);
    } catch {
      toast.error('Failed to load enrolled students roster.');
      setRosterStudents([]);
    } finally {
      setLoadingRoster(false);
    }
  }

  async function downloadCourseCsv(course: Course) {
    try {
      const { data } = await api.get(`/admin/courses/${course.id}/export`, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `course-roster-${course.code}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${course.code} roster sheet.`);
    } catch {
      toast.error('Could not export roster.');
    }
  }

  async function downloadAllEnrollmentsCsv() {
    try {
      const { data } = await api.get('/admin/enrollments/export', { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'all-university-course-enrollments.csv';
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Exported all enrollments sheet.');
    } catch {
      toast.error('Could not export enrollments sheet.');
    }
  }

  const loadCourses = useCallback(async () => {
    try {
      setCourses((await api.get('/admin/courses?page=1&page_size=100')).data.items);
    } catch {
      toast.error('Courses could not be loaded.');
    }
  }, []);

  const loadTaxonomy = useCallback(async () => {
    try {
      const [domainResponse, skillResponse] = await Promise.all([
        api.get('/admin/domains?page=1&page_size=100'),
        api.get('/admin/skills?page=1&page_size=100'),
      ]);
      setDomains(domainResponse.data.items);
      setSkills(skillResponse.data.items);
    } catch {
      toast.error('Taxonomy could not be loaded.');
    }
  }, []);

  useEffect(() => {
    void loadCourses();
    void loadTaxonomy();
  }, [loadCourses, loadTaxonomy]);

  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin' && user.role !== 'super_admin') return <Navigate to="/dashboard" replace />;

  async function createCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.post(`/admin/courses${embedOnCreate ? '?embed=true' : ''}`, {
        code: form.code.trim().toUpperCase(),
        title: form.title.trim(),
        department: form.department,
        credit_hours: form.credit_hours,
        seats_total: form.seats_total,
        domain_ids: form.domain_id ? [form.domain_id] : [],
        description: '',
        status: 'offered',
        seats_taken: 0,
        semester_offered: [],
        prerequisites: [],
        skill_ids: [],
      });
      setForm({ ...form, code: '', title: '', domain_id: '' });
      setEmbedOnCreate(false);
      await loadCourses();
      toast.success(embedOnCreate ? 'Course added and vector embeddings indexed.' : 'Course added to the catalog.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Course could not be added. Check code and fields.'));
    }
  }

  async function createDomain(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.post('/admin/domains', domainForm);
      setDomainForm({ name: '', slug: '', description: '' });
      await loadTaxonomy();
      toast.success('Domain created successfully.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Domain could not be added.'));
    }
  }

  async function createSkill(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.post('/admin/skills', { ...skillForm, aliases: [], is_active: true });
      setSkillForm({ ...skillForm, name: '', slug: '' });
      await loadTaxonomy();
      toast.success('Skill added successfully.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Skill could not be added.'));
    }
  }

  async function updateAvailability(course: Course, nextStatus?: string, nextSemesters?: number[], nextDept?: string) {
    const statusToSet = nextStatus ?? (course.status === 'offered' ? 'seats_full' : 'offered');
    const total = Number(course.seats_total || 40);
    const taken = Number(course.seats_taken || 0);
    try {
      await api.patch(`/admin/courses/${course.id}/availability`, {
        status: statusToSet,
        seats_total: total,
        seats_taken: taken,
        ...(nextSemesters !== undefined ? { semester_offered: nextSemesters } : {}),
        ...(nextDept !== undefined ? { department: nextDept } : {}),
      });
      await loadCourses();
      toast.success(`Updated ${course.code}.`);
    } catch {
      toast.error('Availability could not be changed.');
    }
  }

  async function deleteCourse(course: Course) {
    try {
      await api.delete(`/admin/courses/${course.id}`);
      await loadCourses();
      toast.success(`Course ${course.code} removed.`);
    } catch {
      toast.error('Course could not be removed.');
    }
  }

  async function toggleEmbedding(course: Course) {
    try {
      if (course.has_embedding) {
        await api.post(`/admin/courses/${course.id}/embed`);
        toast.success(`Vector embedding re-indexed for ${course.code}.`);
      } else {
        await api.post(`/admin/courses/${course.id}/embed`);
        toast.success(`Vector embedding generated for ${course.code}!`);
      }
      await loadCourses();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to generate embedding for course.'));
    }
  }

  return (
    <AdminShell active="catalog">
        <div className="page-heading">
          <div>
            <h1>Catalog &amp; taxonomy</h1>
            <p className="mt-1 text-[0.875rem] text-[#52606D] dark:text-[#94A3B8]">
              Canonical courses, domain taxonomies, and competency mappings.
            </p>
          </div>
          <span className="role-chip">
            <GraduationCap size={15} /> {user.role.replace('_', ' ')}
          </span>
        </div>

        <div className="segmented-tabs" role="tablist" aria-label="Catalog sections">
          <button role="tab" aria-selected={tab === 'courses'} onClick={() => setTab('courses')}>
            <BookOpen size={15} /> Courses
          </button>
          <button role="tab" aria-selected={tab === 'taxonomy'} onClick={() => setTab('taxonomy')}>
            <Tags size={15} /> Domains &amp; skills
          </button>
        </div>

        {tab === 'courses' ? (
          <section className="content-section catalog-section">
            <div className="section-heading">
              <div>
                <h2>University courses</h2>
                <p>{courses.length} records</p>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="button-secondary"
                  onClick={() => void downloadAllEnrollmentsCsv()}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Download size={14} /> Export Enrollments Sheet (CSV)
                </button>
                <Link className="button-secondary" to="/admin/syllabi">
                  Syllabus processing
                </Link>
              </div>
            </div>

            {/* Course addition form with Domain selection */}
            <form className="catalog-form" onSubmit={createCourse} style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <input
                aria-label="Course code"
                placeholder="CS-401"
                required
                value={form.code}
                onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })}
                style={{ flex: '1 1 90px', minWidth: '90px' }}
              />
              <input
                aria-label="Course title"
                placeholder="Course title"
                required
                value={form.title}
                onChange={(event) => setForm({ ...form, title: event.target.value })}
                style={{ flex: '3 1 180px', minWidth: '180px' }}
              />
              <select
                aria-label="Course domain"
                value={form.domain_id}
                onChange={(event) => setForm({ ...form, domain_id: event.target.value })}
                style={{ flex: '2 1 150px', minWidth: '150px' }}
              >
                <option value="">Select Domain (Optional)</option>
                {domains.map((domain) => (
                  <option key={domain.id} value={domain.id}>
                    {domain.name}
                  </option>
                ))}
              </select>
              <input
                aria-label="Credit hours"
                type="number"
                min={1}
                max={6}
                value={form.credit_hours}
                onChange={(event) => setForm({ ...form, credit_hours: Number(event.target.value) })}
                style={{ width: '65px' }}
              />
              <input
                aria-label="Seat capacity"
                type="number"
                min={0}
                value={form.seats_total}
                onChange={(event) => setForm({ ...form, seats_total: Number(event.target.value) })}
                style={{ width: '75px' }}
              />
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '0.8rem',
                  color: '#475569',
                  cursor: 'pointer',
                  userSelect: 'none',
                }}
                title="Automatically generate vector embedding upon creation"
              >
                <input
                  type="checkbox"
                  checked={embedOnCreate}
                  onChange={(e) => setEmbedOnCreate(e.target.checked)}
                />
                Embed
              </label>
              <button className="button-primary compact">
                <Plus size={15} /> Add course
              </button>
            </form>

            {/* Table with Domain & Embedding Columns */}
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Course</th>
                    <th>Domain</th>
                    <th>Department</th>
                    <th>Semester</th>
                    <th>Seats</th>
                    <th>Embedding</th>
                    <th>Availability</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {courses.map((course) => (
                    <tr key={course.id}>
                      <td><strong>{course.code}</strong></td>
                      <td>{course.title}</td>
                      <td>
                        <span
                          style={{
                            fontSize: '0.78rem',
                            padding: '2px 8px',
                            borderRadius: '4px',
                            background: course.domain && course.domain !== 'General' ? '#e0f2fe' : '#f1f5f9',
                            color: course.domain && course.domain !== 'General' ? '#0369a1' : '#64748b',
                            fontWeight: 600,
                          }}
                        >
                          {course.domain || 'General'}
                        </span>
                      </td>
                      <td>
                        <select
                          aria-label={`Department for ${course.code}`}
                          value={course.department || 'General'}
                          onChange={(e) => void updateAvailability(course, course.status, undefined, e.target.value)}
                          style={{ fontSize: '0.78rem', padding: '2px 6px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                        >
                          {Array.from(new Set([
                            course.department || 'General',
                            'Computer Science',
                            'Software Engineering',
                            'Artificial Intelligence',
                            'Data Science',
                            'Cyber Security',
                            'Electrical Engineering',
                            'General',
                          ])).map((dept) => (
                            <option key={dept} value={dept}>{dept}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          aria-label={`Semester for ${course.code}`}
                          value={course.semester_offered?.[0] ? String(course.semester_offered[0]) : ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            void updateAvailability(course, course.status, val ? [Number(val)] : []);
                          }}
                          style={{ fontSize: '0.78rem', padding: '2px 6px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                        >
                          <option value="">All Sem</option>
                          {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                            <option key={s} value={String(s)}>Sem {s}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => void openRoster(course)}
                          style={{
                            background: course.seats_taken > 0 ? '#ecfdf5' : '#f8fafc',
                            border: `1px solid ${course.seats_taken > 0 ? '#a7f3d0' : '#e2e8f0'}`,
                            color: course.seats_taken > 0 ? '#047857' : '#64748b',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            fontWeight: 600,
                            fontSize: '0.8rem',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                          }}
                          title="Click to view enrolled students roster"
                        >
                          <Users size={12} />
                          <span>{course.seats_taken ?? 0} / {course.seats_total ?? 40}</span>
                        </button>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`status-pill ${course.has_embedding ? 'offered' : 'not_offered'}`}
                          onClick={() => void toggleEmbedding(course)}
                          title={
                            course.has_embedding
                              ? 'Vector embedding indexed for RAG & semantic search. Click to re-index.'
                              : 'No vector embedding. Click to generate embedding.'
                          }
                          style={{
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                          }}
                        >
                          {course.has_embedding ? (
                            <>
                              <CheckCircle2 size={13} /> Yes
                            </>
                          ) : (
                            'No'
                          )}
                        </button>
                      </td>
                      <td>
                        <select
                          aria-label={`Availability for ${course.code}`}
                          className={`status-pill ${course.status}`}
                          value={course.status}
                          onChange={(e) => void updateAvailability(course, e.target.value)}
                          style={{ cursor: 'pointer', fontWeight: 600, fontSize: '0.78rem', padding: '3px 8px', borderRadius: '999px' }}
                        >
                          <option value="offered">Offered</option>
                          <option value="seats_full">Seats Full</option>
                          <option value="not_offered">Not Offered</option>
                        </select>
                      </td>
                      <td>
                        <button className="icon-button danger" aria-label={`Delete ${course.code}`} onClick={() => void deleteCourse(course)}>
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {courses.length === 0 && (
                    <tr>
                      <td colSpan={8} className="empty-cell">
                        No courses in the catalog.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Course Enrollment Roster Modal / Sheet */}
            {rosterCourse && (
              <div
                style={{
                  position: 'fixed',
                  inset: 0,
                  backgroundColor: 'rgba(15, 23, 42, 0.65)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 1000,
                  padding: '1rem',
                }}
              >
                <div
                  className="bg-white dark:bg-[#111722] border border-[#E2E6EC] dark:border-[#1E293B] text-[#0B1F33] dark:text-[#F1F5F9] rounded-[12px] max-w-[850px] w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6"
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem' }}>
                    <div>
                      <span className="eyebrow font-bold">COURSE ENROLLMENT ROSTER</span>
                      <h2 className="my-1 text-[1.4rem] font-bold text-[#0B1F33] dark:text-[#F1F5F9]">
                        {rosterCourse.code} · {rosterCourse.title}
                      </h2>
                      <p className="m-0 text-[0.88rem] text-[#52606D] dark:text-[#94A3B8]">
                        Seats: <strong>{rosterCourse.seats_taken}</strong> / {rosterCourse.seats_total} taken · {rosterCourse.department}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => setRosterCourse(null)}
                      aria-label="Close roster"
                    >
                      <X size={20} />
                    </button>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '8px' }}>
                    <span className="text-[0.9rem] font-semibold text-[#0B1F33] dark:text-[#F1F5F9]">
                      Enrolled Students ({rosterStudents.length})
                    </span>
                    <button
                      type="button"
                      className="button-primary compact"
                      onClick={() => void downloadCourseCsv(rosterCourse)}
                      disabled={!rosterStudents.length}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Download size={14} /> Download Course Roster (CSV)
                    </button>
                  </div>

                  {loadingRoster ? (
                    <div className="student-loading" aria-label="Loading student roster" />
                  ) : rosterStudents.length === 0 ? (
                    <div className="text-center py-10 px-4 rounded-[8px] border border-dashed border-[#CBD2D9] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17]">
                      <Users size={32} className="text-[#829AB1] dark:text-[#64748B] mx-auto mb-2" />
                      <p className="m-0 font-semibold text-[#0B1F33] dark:text-[#F1F5F9]">No students have enrolled in this course yet.</p>
                      <p className="mt-1 mb-0 text-[0.85rem] text-[#52606D] dark:text-[#94A3B8]">
                        Students can select and enroll in this course from their Recommended Electives portal.
                      </p>
                    </div>
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Student Name</th>
                            <th>Roll Number</th>
                            <th>Email</th>
                            <th>Dept / Batch</th>
                            <th>Semester</th>
                            <th>Enrolled Date</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rosterStudents.map((s, idx) => (
                            <tr key={s.id || s._id || idx}>
                              <td>{idx + 1}</td>
                              <td><strong>{s.student_name}</strong></td>
                              <td><code>{s.roll_number}</code></td>
                              <td>{s.student_email}</td>
                              <td>{s.department} {s.batch ? `(${s.batch})` : ''}</td>
                              <td>Sem {s.semester || 1}</td>
                              <td>{s.enrolled_at ? new Date(s.enrolled_at).toLocaleString() : 'Active'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        ) : (
          <div className="taxonomy-grid">
            <section className="content-section">
              <div className="section-heading">
                <div>
                  <h2>Domains</h2>
                  <p>{domains.length} listed</p>
                </div>
              </div>
              <form className="taxonomy-form" onSubmit={createDomain}>
                <input
                  aria-label="Domain name"
                  placeholder="Domain name (e.g. AI / Machine Learning)"
                  required
                  value={domainForm.name}
                  onChange={(event) => setDomainForm({ ...domainForm, name: event.target.value })}
                />
                <input
                  aria-label="Domain slug"
                  placeholder="domain-slug"
                  required
                  value={domainForm.slug}
                  onChange={(event) => setDomainForm({ ...domainForm, slug: event.target.value.toLowerCase().replace(/\s+/g, '-') })}
                />
                <textarea
                  aria-label="Domain description"
                  placeholder="Description"
                  value={domainForm.description}
                  onChange={(event) => setDomainForm({ ...domainForm, description: event.target.value })}
                />
                <button className="button-primary compact">
                  <Plus size={15} /> Add domain
                </button>
              </form>
              <ul className="taxonomy-list">
                {domains.map((domain) => (
                  <li key={domain.id}>
                    <strong>{domain.name}</strong>
                    <span>{domain.slug}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="content-section">
              <div className="section-heading">
                <div>
                  <h2>Canonical skills</h2>
                  <p>{skills.length} listed</p>
                </div>
              </div>
              <form className="taxonomy-form" onSubmit={createSkill}>
                <input
                  aria-label="Skill name"
                  placeholder="Skill name"
                  required
                  value={skillForm.name}
                  onChange={(event) => setSkillForm({ ...skillForm, name: event.target.value })}
                />
                <input
                  aria-label="Skill slug"
                  placeholder="skill-slug"
                  required
                  value={skillForm.slug}
                  onChange={(event) => setSkillForm({ ...skillForm, slug: event.target.value.toLowerCase().replace(/\s+/g, '-') })}
                />
                <select
                  aria-label="Skill domain"
                  required
                  value={skillForm.domain_id}
                  onChange={(event) => setSkillForm({ ...skillForm, domain_id: event.target.value })}
                >
                  <option value="">Choose domain</option>
                  {domains.map((domain) => (
                    <option key={domain.id} value={domain.id}>
                      {domain.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Skill category"
                  value={skillForm.category}
                  onChange={(event) => setSkillForm({ ...skillForm, category: event.target.value })}
                >
                  <option value="technical">Technical</option>
                  <option value="soft">Soft</option>
                  <option value="tool">Tool</option>
                </select>
                <button className="button-primary compact">
                  <Plus size={15} /> Add skill
                </button>
              </form>
              <ul className="taxonomy-list">
                {skills.map((skill) => (
                  <li key={skill.id}>
                    <strong>{skill.name}</strong>
                    <span>{skill.category}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
    </AdminShell>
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

  useEffect(() => {
    api
      .get('/admin/courses?page=1&page_size=100')
      .then(({ data }) => setCourses(data.items))
      .catch(() => toast.error('Courses could not be loaded.'));
  }, []);

  useEffect(() => {
    if (!taskId) return undefined;
    let finished = false;
    let timer: number | undefined;

    const poll = async () => {
      if (finished) return;
      try {
        const { data } = await api.get(`/tasks/${taskId}`);
        setTaskStatus(data.status);
        if (data.status === 'completed' || data.status === 'success') {
          finished = true;
          if (timer) window.clearInterval(timer);
          toast.success('Syllabus parsed and indexed into RAG system successfully!', { id: `task-${taskId}` });
        } else if (data.status === 'failed' || data.status === 'failure') {
          finished = true;
          if (timer) window.clearInterval(timer);
          toast.error(data.error || 'Syllabus processing failed.', { id: `task-${taskId}` });
        }
      } catch {
        // Silently retry on polling glitch
      }
    };

    void poll();
    timer = window.setInterval(() => void poll(), 2000);
    return () => {
      finished = true;
      if (timer) window.clearInterval(timer);
    };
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
      const { data } = await api.post(`/admin/courses/${courseId}/syllabus`, body, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setTaskId(data.task_id);
      setTaskStatus('queued');
      toast.success('Syllabus queued for parsing and RAG indexing.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Syllabus could not be uploaded. Check the PDF format.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminShell active="syllabi">
        <div className="page-heading">
          <div>
            <h1>Syllabus library</h1>
            <p className="mt-1 text-[0.875rem] text-[#52606D] dark:text-[#94A3B8]">
              Upload course outline PDFs to extract skill vectors and update RAG indices.
            </p>
          </div>
        </div>

        <section className="content-section syllabus-upload">
          <div className="section-heading">
            <div>
              <h2>Upload a course syllabus</h2>
              <p>PDF files up to 10 MB (machine-readable)</p>
            </div>
          </div>

          <form className="syllabus-form" onSubmit={submit}>
            <label>
              Course
              <select required value={courseId} onChange={(event) => setCourseId(event.target.value)}>
                <option value="">Select course</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.code} · {course.title} {course.domain ? `(${course.domain})` : ''}
                  </option>
                ))}
              </select>
            </label>
            <label>
              PDF syllabus
              <input
                type="file"
                accept="application/pdf,.pdf"
                required
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
            </label>
            <button className="button-primary" disabled={busy}>
              {busy ? 'Uploading…' : 'Upload & index'}
            </button>
          </form>

          {taskId && (() => {
            const stage =
              taskStatus === 'completed'
                ? 3
                : taskStatus === 'processing' || taskStatus === 'running'
                ? 2
                : taskStatus === 'failed'
                ? 0
                : 1;
            const stages = [
              { num: 1, label: 'Extracting text' },
              { num: 2, label: 'Mapping skill vectors' },
              { num: 3, label: 'Indexed' },
            ];
            return (
              <div className="task-state mt-4 rounded-[8px] border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] p-4" role="status">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    {taskStatus === 'completed' && <CheckCircle2 size={17} className="text-[#4CB034]" />}
                    <strong className="text-[0.875rem] capitalize text-[#0B1F33] dark:text-[#F1F5F9]">
                      {taskStatus || 'queued'}
                    </strong>
                  </div>
                  <span className="text-[0.72rem] font-mono text-[#829AB1] dark:text-[#64748B] tabular-nums">
                    Task {taskId}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {stages.map((s) => {
                    const done = stage >= s.num;
                    const active = stage === s.num && taskStatus !== 'completed';
                    return (
                      <div key={s.num} className="space-y-1">
                        <div className="h-1.5 w-full rounded-full bg-[#E2E6EC] dark:bg-[#1E293B] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              taskStatus === 'failed'
                                ? 'bg-[#DC2626]'
                                : done
                                ? 'bg-[#4CB034]'
                                : 'bg-transparent'
                            }`}
                            style={{
                              width: done ? '100%' : '0%',
                              transition: 'width 400ms cubic-bezier(0.22, 1, 0.36, 1)',
                            }}
                          />
                        </div>
                        <span
                          className={`block text-[0.72rem] font-medium ${
                            done
                              ? 'text-[#338221] dark:text-[#4CB034]'
                              : active
                              ? 'text-[#0F4C81] dark:text-[#60A5FA]'
                              : 'text-[#829AB1] dark:text-[#64748B]'
                          }`}
                        >
                          {s.num}. {s.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </section>
    </AdminShell>
  );
}