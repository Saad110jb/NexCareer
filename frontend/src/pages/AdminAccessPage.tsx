import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { Check, Copy, Eye, EyeOff, Globe, Key, Pencil, Plus, RotateCcw, ShieldCheck, Trash2, Upload, UserCheck, Users, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client';
import { useAuthStore } from '../store/authStore';
import { AdminShell } from '../components/AdminShell';

type AuthorizedUser = {
  id: string;
  email: string;
  role: string;
  batch?: string;
  department?: string;
  status: string;
  temp_password?: string;
};

type SignupRequest = {
  id: string;
  email: string;
  full_name: string;
  roll_no: string;
  status: string;
};

type CounselorUser = {
  id: string;
  full_name: string;
  email: string;
  department?: string;
};

type CounselorAssignment = {
  id: string;
  counselor_id: string;
  counselor_name?: string;
  counselor_email?: string;
  scope: string;
  batch?: string;
  department?: string;
  student_id?: string;
  created_by_name?: string;
  created_at?: string;
  active: boolean;
};

type DomainRecord = {
  id?: string;
  domain: string;
  role_scope: string;
  is_default?: boolean;
};

function getErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'response' in err) {
    const res = (err as { response?: { data?: { message?: string; detail?: string } } }).response;
    if (res?.data?.message) return res.data.message;
    if (res?.data?.detail) return res.data.detail;
  }
  return fallback;
}

export function AdminAccessPage() {
  const user = useAuthStore((state) => state.user);

  const isHeadAdmin = user?.role === 'super_admin' || Boolean(user?.is_head_admin);

  // Authorized users & requests state
  const [authorized, setAuthorized] = useState<AuthorizedUser[]>([]);
  const [requests, setRequests] = useState<SignupRequest[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'student' | 'counselor' | 'admin'>('student');
  const [batch, setBatch] = useState('2024');
  const [department, setDepartment] = useState('Computer Science');
  const [busy, setBusy] = useState(false);

  // Password revelation state
  const [lastProvisioned, setLastProvisioned] = useState<{
    email: string;
    role: string;
    temp_password?: string;
  } | null>(null);
  const [showPasswords, setShowPasswords] = useState(false);
  const [newlyAddedEmail, setNewlyAddedEmail] = useState<string | null>(null);
  const [confirmDeleteEmail, setConfirmDeleteEmail] = useState<string | null>(null);
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);
  const [csvImportState, setCsvImportState] = useState<{
    status: 'validating' | 'done' | 'error';
    fileName: string;
    created: number;
    rejected: number;
  } | null>(null);

  // Counselor batch assignments state
  const [counselors, setCounselors] = useState<CounselorUser[]>([]);
  const [assignments, setAssignments] = useState<CounselorAssignment[]>([]);
  const [selectedCounselorId, setSelectedCounselorId] = useState('');
  const [assignBatch, setAssignBatch] = useState('2024');
  const [assigningCounselor, setAssigningCounselor] = useState(false);

  // Email domains state
  const [defaultDomains, setDefaultDomains] = useState<DomainRecord[]>([
    { domain: 'cfd.nu.edu.pk', role_scope: 'student', is_default: true },
    { domain: 'nu.edu.pk', role_scope: 'all', is_default: true },
  ]);
  const [customDomains, setCustomDomains] = useState<DomainRecord[]>([]);
  const [newDomain, setNewDomain] = useState('');
  const [newDomainScope, setNewDomainScope] = useState<'all' | 'student' | 'counselor' | 'admin'>('all');
  const [addingDomain, setAddingDomain] = useState(false);

  // Edit user modal state
  const [editingUser, setEditingUser] = useState<AuthorizedUser | null>(null);
  const [editRole, setEditRole] = useState<'student' | 'counselor' | 'admin'>('student');
  const [editBatch, setEditBatch] = useState('2024');
  const [editDepartment, setEditDepartment] = useState('Computer Science');
  const [editStatus, setEditStatus] = useState<'authorized' | 'revoked'>('authorized');
  const [editPassword, setEditPassword] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  async function loadAccessRecords() {
    try {
      const [allowedRes, pendingRes] = await Promise.all([
        api.get('/access/authorized?page=1&page_size=100').catch(() => ({ data: { items: [] } })),
        api.get('/access/requests?status=pending&page=1&page_size=100').catch(() => ({ data: { items: [] } })),
      ]);
      setAuthorized(allowedRes.data?.items || []);
      setRequests(pendingRes.data?.items || []);
    } catch {
      toast.error('Access records could not be loaded.');
    }
  }

  async function loadCounselorData() {
    try {
      const [cRes, aRes] = await Promise.all([
        api.get('/admin/counselors').catch(() => ({ data: { items: [] } })),
        api.get('/admin/counselor-assignments').catch(() => ({ data: { items: [] } })),
      ]);
      const cList = cRes.data?.items || [];
      setCounselors(cList);
      if (cList.length > 0 && !selectedCounselorId) {
        setSelectedCounselorId(cList[0].id);
      }
      setAssignments(aRes.data?.items || []);
    } catch {
      // Silently ignore or warn
    }
  }

  async function loadDomains() {
    try {
      const res = await api.get('/access/domains').catch(() => ({
        data: {
          defaults: [
            { domain: 'cfd.nu.edu.pk', role_scope: 'student', is_default: true },
            { domain: 'nu.edu.pk', role_scope: 'all', is_default: true },
          ],
          custom: [],
        },
      }));
      if (res.data?.defaults) setDefaultDomains(res.data.defaults);
      if (res.data?.custom) setCustomDomains(res.data.custom);
    } catch {
      // Fallback
    }
  }

  useEffect(() => {
    if (user && (user.role === 'admin' || user.role === 'super_admin')) {
      void loadAccessRecords();
      void loadCounselorData();
      void loadDomains();
    }
  }, [user]);

  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin' && user.role !== 'super_admin') return <Navigate to="/dashboard" replace />;

  async function addAuthorized(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setLastProvisioned(null);
    try {
      const res = await api.post<{
        id: string;
        email: string;
        role: string;
        temp_password?: string;
        status: string;
      }>('/access/authorized', {
        email: email.trim().toLowerCase(),
        role,
        batch: role === 'student' ? batch : undefined,
        department,
      });

      const tempPwd = res.data.temp_password || (role === 'student' ? `${email.trim().toLowerCase().split('@')[0]}@123` : undefined);
      setLastProvisioned({
        email: res.data.email,
        role: res.data.role,
        temp_password: tempPwd,
      });
      setNewlyAddedEmail(res.data.email.toLowerCase());
      window.setTimeout(() => setNewlyAddedEmail(null), 1500);

      setEmail('');
      await loadAccessRecords();
      toast.success(`${role.toUpperCase()} authorized successfully!`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not authorize this email. Check domain rules.'));
    } finally {
      setBusy(false);
    }
  }

  async function review(id: string, decision: 'approve' | 'reject') {
    try {
      await api.post(`/access/requests/${id}/${decision}`, {});
      await loadAccessRecords();
      toast.success(`Request ${decision}d.`);
    } catch (err) {
      toast.error(getErrorMessage(err, `Request could not be ${decision}d.`));
    }
  }

  async function importCsv(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setCsvImportState({ status: 'validating', fileName: file.name, created: 0, rejected: 0 });
    const body = new FormData();
    body.append('file', file);
    try {
      const { data } = await api.post('/access/authorized/bulk', body, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const createdCount = data.created?.length || 0;
      const rejectedCount = data.rejected?.length || 0;
      setCsvImportState({ status: 'done', fileName: file.name, created: createdCount, rejected: rejectedCount });
      toast.success(`${createdCount} accounts processed; ${rejectedCount} rejected.`);
      await loadAccessRecords();
    } catch (err) {
      setCsvImportState({ status: 'error', fileName: file.name, created: 0, rejected: 0 });
      toast.error(getErrorMessage(err, 'CSV import failed. Check file format and email domains.'));
    } finally {
      event.target.value = '';
    }
  }

  function openEditModal(record: AuthorizedUser) {
    setEditingUser(record);
    setEditRole((record.role as 'student' | 'counselor' | 'admin') || 'student');
    setEditBatch(record.batch || '2024');
    setEditDepartment(record.department || 'Computer Science');
    setEditStatus((record.status as 'authorized' | 'revoked') || 'authorized');
    setEditPassword('');
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    setSavingEdit(true);
    try {
      const payload: {
        role: string;
        batch?: string;
        department?: string;
        status: string;
        password?: string;
      } = {
        role: editRole,
        batch: editRole === 'student' ? editBatch : undefined,
        department: editDepartment,
        status: editStatus,
      };
      if (editPassword.trim()) {
        payload.password = editPassword.trim();
      }
      await api.put(`/access/authorized/${encodeURIComponent(editingUser.email)}`, payload);
      toast.success(`Account ${editingUser.email} updated successfully!`);
      if (editPassword.trim()) {
        toast.success(`Password updated for ${editingUser.email}: ${editPassword.trim()}`, { duration: 6000 });
      }
      setEditingUser(null);
      await loadAccessRecords();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not update user details.'));
    } finally {
      setSavingEdit(false);
    }
  }

  async function restore(record: AuthorizedUser) {
    try {
      await api.post(`/access/authorized/${encodeURIComponent(record.email)}/restore`, {});
      await loadAccessRecords();
      toast.success(`Account ${record.email} restored. User can now log in.`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to restore account.'));
    }
  }

  async function revoke(record: AuthorizedUser) {
    try {
      await api.delete(`/access/authorized/${encodeURIComponent(record.email)}`);
      await loadAccessRecords();
      toast.success(`Access revoked for ${record.email}.`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Access could not be revoked.'));
    }
  }

  async function deletePermanent(record: AuthorizedUser) {
    try {
      await api.delete(`/access/authorized/${encodeURIComponent(record.email)}/permanent`);
      setConfirmDeleteEmail(null);
      await loadAccessRecords();
      toast.success(`Account ${record.email} permanently deleted.`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not delete user.'));
    }
  }

  async function handleAssignCounselor(e: FormEvent) {
    e.preventDefault();
    if (!selectedCounselorId) {
      toast.error('Please select a counselor to assign.');
      return;
    }
    setAssigningCounselor(true);
    try {
      await api.post('/admin/counselor-assignments', {
        counselor_id: selectedCounselorId,
        scope: 'batch',
        batch: assignBatch.trim(),
        department,
      });
      toast.success(`Counselor assigned to Batch ${assignBatch}!`);
      await loadCounselorData();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to assign counselor. Only Head Admin can assign.'));
    } finally {
      setAssigningCounselor(false);
    }
  }

  async function handleUnassignCounselor(assignmentId: string) {
    try {
      await api.delete(`/admin/counselor-assignments/${assignmentId}`);
      toast.success('Counselor batch assignment removed.');
      await loadCounselorData();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to remove assignment. Only Head Admin can unassign.'));
    }
  }

  async function handleAddDomain(e: FormEvent) {
    e.preventDefault();
    if (!newDomain.trim()) return;
    setAddingDomain(true);
    try {
      await api.post('/access/domains', {
        domain: newDomain.trim(),
        role_scope: newDomainScope,
      });
      toast.success(`Domain @${newDomain.trim().replace(/^@/, '')} added successfully!`);
      setNewDomain('');
      await loadDomains();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to add domain. Check permissions and uniqueness.'));
    } finally {
      setAddingDomain(false);
    }
  }

  async function handleRemoveDomain(domainKey: string) {
    try {
      await api.delete(`/access/domains/${encodeURIComponent(domainKey)}`);
      toast.success(`Custom domain removed.`);
      await loadDomains();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to remove custom domain.'));
    }
  }

  function copyToClipboard(text: string, label = 'Password') {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied to clipboard!`);
  }

  const emailHint = role === 'student'
    ? 'Student domain must be @cfd.nu.edu.pk'
    : 'Admin/Counselor domain must be @nu.edu.pk';

  const emailPlaceholder = role === 'student'
    ? 'e.g. f223411@cfd.nu.edu.pk'
    : 'e.g. name@nu.edu.pk';

  return (
    <AdminShell active="access">
        <div className="page-heading">
          <div>
            <h1>Access Control &amp; Governance</h1>
            <p className="mt-1 text-[0.875rem] text-[#52606D] dark:text-[#94A3B8]">
              University access policies, batch assignments, and domain verification.
            </p>
          </div>
          <div className="inline-flex items-center rounded-[8px] border border-[#E2E6EC] dark:border-[#1E293B] bg-white dark:bg-[#111722] p-0.5 text-[0.8rem]">
            <span
              className={`px-2.5 py-1 rounded-[6px] font-medium ${
                !isHeadAdmin
                  ? 'bg-[#0F4C81] dark:bg-[#2563EB] text-white'
                  : 'text-[#829AB1] dark:text-[#64748B]'
              }`}
            >
              Admin
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] font-medium ${
                isHeadAdmin
                  ? 'bg-[#0F4C81] dark:bg-[#2563EB] text-white'
                  : 'text-[#829AB1] dark:text-[#64748B]'
              }`}
            >
              <ShieldCheck size={14} /> Head Admin
            </span>
          </div>
        </div>

        {/* Temporary Password Revelation Banner */}
        {lastProvisioned && (
          <div
            style={{
              marginBottom: '20px',
              padding: '16px 20px',
              borderRadius: '8px',
              background: '#ecfdf5',
              border: '1px solid #10b981',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, color: '#065f46' }}>
                <Key size={18} /> Account Authorized &amp; Provisioned Successfully
              </div>
              <button
                onClick={() => setLastProvisioned(null)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#6b7280' }}
                aria-label="Close credentials banner"
              >
                <X size={16} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: '0.9rem', color: '#047857' }}>
              User <strong>{lastProvisioned.email}</strong> ({lastProvisioned.role.toUpperCase()}) can now sign in immediately at <code>/login</code> with these credentials:
            </p>
            {lastProvisioned.temp_password && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '4px' }}>
                <span
                  style={{
                    fontFamily: 'monospace',
                    fontSize: '1.05rem',
                    fontWeight: 700,
                    background: '#fff',
                    padding: '6px 12px',
                    borderRadius: '4px',
                    border: '1px solid #6ee7b7',
                    color: '#0f172a',
                  }}
                >
                  {lastProvisioned.temp_password}
                </span>
                <button
                  className="button-secondary compact"
                  onClick={() => copyToClipboard(lastProvisioned.temp_password!, 'Generated password')}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Copy size={14} /> Copy Password
                </button>
              </div>
            )}
          </div>
        )}

        <div className="access-grid">
          {/* LEFT COLUMN: Authorized Accounts & Counselor Batch Assignment */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Section 1: Authorized Accounts */}
            <section className="content-section">
              <div className="section-heading">
                <div>
                  <h2>Authorized Accounts</h2>
                  <p>{authorized.length} listed</p>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <button
                    className="button-secondary"
                    onClick={() => setShowPasswords(!showPasswords)}
                    style={{ fontSize: '0.82rem', padding: '6px 10px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    title="Toggle password column visibility"
                  >
                    {showPasswords ? <EyeOff size={14} /> : <Eye size={14} />}
                    {showPasswords ? 'Hide Passwords' : 'Show Passwords'}
                  </button>
                  <label className="button-secondary file-button">
                    <Upload size={16} /> Import CSV
                    <input type="file" accept=".csv,text/csv" onChange={(event) => void importCsv(event)} />
                  </label>
                </div>
              </div>

              {/* Authorize User Form */}
              <form className="authorize-form" onSubmit={addAuthorized} style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ flex: '2 1 200px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <input
                    aria-label="University email"
                    type="email"
                    placeholder={emailPlaceholder}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                    style={{ width: '100%' }}
                  />
                  <small style={{ color: '#64748b', fontSize: '0.75rem' }}>{emailHint}</small>
                </div>

                <div style={{ flex: '1 1 130px' }}>
                  <select
                    aria-label="Account role"
                    value={role}
                    onChange={(event) => setRole(event.target.value as typeof role)}
                    style={{ width: '100%' }}
                  >
                    <option value="student">Student</option>
                    <option value="counselor">Counselor</option>
                    {isHeadAdmin && <option value="admin">University Admin</option>}
                  </select>
                </div>

                {role === 'student' && (
                  <div style={{ width: '100px' }}>
                    <select
                      aria-label="Student batch"
                      value={batch}
                      onChange={(e) => setBatch(e.target.value)}
                      style={{ width: '100%' }}
                    >
                      <option value="2022">2022</option>
                      <option value="2023">2023</option>
                      <option value="2024">2024</option>
                      <option value="2025">2025</option>
                      <option value="2026">2026</option>
                    </select>
                  </div>
                )}

                <div style={{ width: '140px' }}>
                  <select
                    aria-label="Department"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    style={{ width: '100%' }}
                  >
                    <option value="Computer Science">CS</option>
                    <option value="Software Engineering">SE</option>
                    <option value="Data Science">DS</option>
                    <option value="Artificial Intelligence">AI</option>
                    <option value="Cyber Security">CYS</option>
                  </select>
                </div>

                <button className="button-primary compact" disabled={busy} style={{ alignSelf: 'flex-start' }}>
                  <Plus size={16} /> Add
                </button>
              </form>

              {/* CSV Bulk Import Progress Drawer */}
              {csvImportState && (
                <div className="admin-domain-enter mt-3 rounded-[8px] border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] p-3">
                  <div className="flex items-center justify-between gap-2 text-[0.8125rem] mb-2">
                    <span className="font-medium text-[#0B1F33] dark:text-[#F1F5F9]">
                      {csvImportState.status === 'validating'
                        ? `Validating ${csvImportState.fileName} against domain policies…`
                        : csvImportState.status === 'done'
                        ? `Processed ${csvImportState.fileName}`
                        : `Validation failed for ${csvImportState.fileName}`}
                    </span>
                    <div className="flex items-center gap-2">
                      {csvImportState.status === 'done' && (
                        <span className="inline-flex items-center rounded-full bg-[#4CB034]/12 border border-[#4CB034]/25 px-2.5 py-0.5 text-[0.72rem] font-semibold text-[#338221] dark:text-[#4CB034] tabular-nums">
                          {csvImportState.created} Valid • {csvImportState.rejected} Rejected
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setCsvImportState(null)}
                        aria-label="Dismiss CSV summary"
                        className="border-0 bg-transparent text-[#829AB1] cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#E2E6EC] dark:bg-[#1E293B] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        csvImportState.status === 'error'
                          ? 'bg-[#DC2626]'
                          : csvImportState.status === 'done'
                          ? 'bg-[#4CB034]'
                          : 'bg-[#0F4C81] dark:bg-[#2563EB]'
                      }`}
                      style={{
                        width: csvImportState.status === 'validating' ? '65%' : '100%',
                        transition: 'width 350ms cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Authorized Users Table */}
              <div className="table-wrap" style={{ marginTop: '16px' }}>
                <table>
                  <thead>
                    <tr>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Batch / Dept</th>
                      {showPasswords && <th>Password</th>}
                      <th>Status</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {authorized.map((record) => {
                      const displayPwd = record.temp_password || (record.role === 'student' ? `${record.email.split('@')[0]}@123` : '—');
                      const isSelf = record.email.toLowerCase() === (user?.email || '').toLowerCase();
                      const isNewlyAdded = newlyAddedEmail === record.email.toLowerCase();
                      const isConfirmingDelete = confirmDeleteEmail === record.email;
                      return (
                        <tr key={record.id} className={isNewlyAdded ? 'admin-row-insert' : undefined}>
                          <td>
                            <strong>{record.email}</strong>
                            {isSelf && (
                              <span className="ml-1.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[0.68rem] font-semibold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                                You
                              </span>
                            )}
                          </td>
                          <td>
                            <span
                              className={`inline-block rounded px-1.5 py-0.5 text-[0.72rem] font-semibold uppercase ${
                                record.role === 'admin'
                                  ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300'
                                  : record.role === 'counselor'
                                    ? 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300'
                                    : 'bg-slate-100 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200'
                              }`}
                            >
                              {record.role}
                            </span>
                          </td>
                          <td>{[record.batch, record.department].filter(Boolean).join(' · ') || '—'}</td>
                          {showPasswords && (
                            <td className="transition-opacity duration-150">
                              <span style={{ fontFamily: 'monospace', fontSize: '0.82rem', padding: '2px 6px', borderRadius: '4px' }}>
                                {displayPwd}
                              </span>
                              {displayPwd !== '—' && (
                                <button
                                  className="icon-button"
                                  onClick={() => {
                                    copyToClipboard(displayPwd, 'Password');
                                    setCopiedEmail(record.email);
                                    window.setTimeout(() => setCopiedEmail(null), 1500);
                                  }}
                                  title="Copy password"
                                  style={{ marginLeft: '6px' }}
                                >
                                  {copiedEmail === record.email ? (
                                    <Check size={13} className="text-[#4CB034]" />
                                  ) : (
                                    <Copy size={13} />
                                  )}
                                </button>
                              )}
                            </td>
                          )}
                          <td>
                            <span className={`status-pill ${record.status}`}>{record.status}</span>
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', alignItems: 'center' }}>
                              {isConfirmingDelete ? (
                                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#450A0A]/40 px-2.5 py-1 text-[0.75rem]">
                                  <span className="font-medium text-[#B91C1C] dark:text-[#FCA5A5]">Confirm delete?</span>
                                  <button
                                    type="button"
                                    onClick={() => void deletePermanent(record)}
                                    className="font-bold text-[#DC2626] hover:underline border-0 bg-transparent cursor-pointer px-1"
                                  >
                                    Yes
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteEmail(null)}
                                    className="font-medium text-[#52606D] dark:text-[#94A3B8] hover:underline border-0 bg-transparent cursor-pointer px-1"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <button
                                    className="icon-button"
                                    aria-label={`Edit ${record.email}`}
                                    onClick={() => openEditModal(record)}
                                    title="Edit user details"
                                  >
                                    <Pencil size={15} />
                                  </button>
                                  {!isSelf && (
                                    <>
                                      {record.status === 'revoked' ? (
                                        <button
                                          className="icon-button"
                                          style={{ color: '#059669' }}
                                          aria-label={`Restore ${record.email}`}
                                          onClick={() => void restore(record)}
                                          title="Restore access (Enable login)"
                                        >
                                          <RotateCcw size={15} />
                                        </button>
                                      ) : (
                                        <button
                                          className="icon-button danger"
                                          aria-label={`Revoke ${record.email}`}
                                          onClick={() => void revoke(record)}
                                          title="Revoke access"
                                        >
                                          <X size={15} />
                                        </button>
                                      )}
                                      <button
                                        className="icon-button danger"
                                        aria-label={`Delete ${record.email}`}
                                        onClick={() => setConfirmDeleteEmail(record.email)}
                                        title="Permanently delete user"
                                      >
                                        <Trash2 size={15} />
                                      </button>
                                    </>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {authorized.length === 0 && (
                      <tr>
                        <td colSpan={showPasswords ? 6 : 5} className="empty-cell">
                          No authorized accounts yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Section 2: Counselor Batch Assignments */}
            <section className="content-section">
              <div className="section-heading">
                <div>
                  <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Users size={18} /> Counselor Batch Assignments
                  </h2>
                  <p>Assign academic counselors to student batches</p>
                </div>
                {isHeadAdmin ? (
                  <span className="role-chip" style={{ background: '#7c3aed', color: '#fff', fontSize: '0.72rem' }}>
                    Head Admin Authorized
                  </span>
                ) : (
                  <span className="role-chip" style={{ background: '#f1f5f9', color: '#64748b', fontSize: '0.72rem' }}>
                    Read-Only (Head Admin only)
                  </span>
                )}
              </div>

              {isHeadAdmin ? (
                <form onSubmit={handleAssignCounselor} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '16px' }}>
                  <div style={{ flex: '2 1 200px' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '4px' }}>
                      Select Counselor
                    </label>
                    <select
                      value={selectedCounselorId}
                      onChange={(e) => setSelectedCounselorId(e.target.value)}
                      style={{ width: '100%' }}
                      required
                    >
                      {counselors.length === 0 && <option value="">No counselors registered</option>}
                      {counselors.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.full_name} ({c.email})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div style={{ flex: '1 1 120px' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '4px' }}>
                      Batch
                    </label>
                    <select
                      value={assignBatch}
                      onChange={(e) => setAssignBatch(e.target.value)}
                      style={{ width: '100%' }}
                    >
                      <option value="2022">Batch 2022</option>
                      <option value="2023">Batch 2023</option>
                      <option value="2024">Batch 2024</option>
                      <option value="2025">Batch 2025</option>
                      <option value="2026">Batch 2026</option>
                    </select>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                    <button className="button-primary compact" disabled={assigningCounselor || counselors.length === 0}>
                      <UserCheck size={16} /> Assign to Batch
                    </button>
                  </div>
                </form>
              ) : (
                <div className="rounded-[6px] border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] px-3.5 py-2.5 mb-4 text-[0.85rem] text-[#52606D] dark:text-[#94A3B8]">
                  Counselor-to-batch assignments can only be configured by the <strong>Head Administrator</strong>.
                </div>
              )}

              {/* Assignments Table */}
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Counselor</th>
                      <th>Assigned Scope</th>
                      <th>Target Batch</th>
                      <th>Assigned By</th>
                      {isHeadAdmin && <th />}
                    </tr>
                  </thead>
                  <tbody>
                    {assignments.map((assignment) => (
                      <tr key={assignment.id}>
                        <td>
                          <strong>{assignment.counselor_name || assignment.counselor_id}</strong>
                          {assignment.counselor_email && (
                            <div className="text-[0.75rem] text-slate-500 dark:text-slate-400">{assignment.counselor_email}</div>
                          )}
                        </td>
                        <td>
                          <span className="inline-block rounded bg-slate-100 px-2 py-0.5 text-[0.72rem] font-semibold uppercase text-slate-700 dark:bg-blue-500/20 dark:text-blue-200 dark:border dark:border-blue-500/30">
                            {assignment.scope}
                          </span>
                        </td>
                        <td>
                          <strong>Batch {assignment.batch || '—'}</strong>
                        </td>
                        <td>{assignment.created_by_name || 'Administrator'}</td>
                        {isHeadAdmin && (
                          <td>
                            <button
                              className="icon-button danger"
                              aria-label={`Unassign counselor from batch ${assignment.batch}`}
                              onClick={() => void handleUnassignCounselor(assignment.id)}
                              title="Unassign"
                            >
                              <X size={16} />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                    {assignments.length === 0 && (
                      <tr>
                        <td colSpan={isHeadAdmin ? 5 : 4} className="empty-cell">
                          No counselors assigned to batches yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: Allowed Email Domains & Pending Signup Requests */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Section 3: Allowed Email Domains Configuration */}
            <section className="content-section">
              <div className="section-heading">
                <div>
                  <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Globe size={18} /> Allowed Email Domains
                  </h2>
                  <p>Campus domains for authentication</p>
                </div>
              </div>

              {isHeadAdmin ? (
                <form onSubmit={handleAddDomain} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
                  <input
                    type="text"
                    placeholder="e.g. isb.nu.edu.pk"
                    value={newDomain}
                    onChange={(e) => setNewDomain(e.target.value)}
                    required
                    style={{ flex: '2 1 140px' }}
                  />
                  <select
                    value={newDomainScope}
                    onChange={(e) => setNewDomainScope(e.target.value as typeof newDomainScope)}
                    style={{ flex: '1 1 100px' }}
                  >
                    <option value="all">All Roles</option>
                    <option value="student">Student Only</option>
                    <option value="counselor">Counselor Only</option>
                    <option value="admin">Admin Only</option>
                  </select>
                  <button className="button-primary compact" disabled={addingDomain}>
                    <Plus size={16} /> Add Domain
                  </button>
                </form>
              ) : (
                <div className="rounded-[6px] border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] px-3 py-2 mb-3 text-[0.8rem] text-[#52606D] dark:text-[#94A3B8]">
                  Domain configuration is restricted to Head Administrator.
                </div>
              )}

              {/* List of Enabled Domains */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {defaultDomains.map((d) => (
                  <div
                    key={d.domain}
                    className="flex justify-between items-center px-3 py-2 rounded-[8px] border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17]"
                  >
                    <div>
                      <strong className="text-[#0B1F33] dark:text-[#F1F5F9]">@{d.domain}</strong>
                      <span className="ml-2 text-[0.72rem] text-[#52606D] dark:text-[#94A3B8]">
                        ({d.role_scope === 'student' ? 'Student Default' : 'Staff Default'})
                      </span>
                    </div>
                    <span className="text-[0.72rem] px-2 py-0.5 rounded bg-[#E2E6EC] dark:bg-[#1E293B] text-[#52606D] dark:text-[#94A3B8] font-medium">
                      System Default
                    </span>
                  </div>
                ))}

                {customDomains.map((d) => (
                  <div
                    key={d.domain}
                    className="admin-domain-enter flex justify-between items-center px-3 py-2 rounded-[8px] border border-[#0F4C81]/25 dark:border-[#2563EB]/40 bg-[#0F4C81]/[0.06] dark:bg-[#2563EB]/15"
                  >
                    <div className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#4CB034]" />
                      <strong className="text-[#0F4C81] dark:text-[#60A5FA]">@{d.domain}</strong>
                      <span className="text-[0.72rem] text-[#52606D] dark:text-[#94A3B8]">
                        ({d.role_scope.toUpperCase()})
                      </span>
                    </div>
                    {isHeadAdmin && (
                      <button
                        className="icon-button danger"
                        onClick={() => void handleRemoveDomain(d.id || d.domain)}
                        aria-label={`Remove domain ${d.domain}`}
                        title="Remove domain"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* Section 4: Pending Requests */}
            <section className="content-section request-section">
              <div className="section-heading">
                <div>
                  <h2>Pending Requests</h2>
                  <p>Review new account signups</p>
                </div>
                <span className="count-badge">{requests.length}</span>
              </div>
              <div className="request-list">
                {requests.map((request) => (
                  <article className="request-row" key={request.id}>
                    <div>
                      <strong>{request.full_name}</strong>
                      <span>{request.email}</span>
                      <small>{request.roll_no}</small>
                    </div>
                    <div className="request-actions">
                      <button
                        className="icon-button approve"
                        aria-label={`Approve ${request.email}`}
                        onClick={() => void review(request.id, 'approve')}
                      >
                        <Check size={17} />
                      </button>
                      <button
                        className="icon-button danger"
                        aria-label={`Reject ${request.email}`}
                        onClick={() => void review(request.id, 'reject')}
                      >
                        <X size={17} />
                      </button>
                    </div>
                  </article>
                ))}
                {requests.length === 0 && <p className="empty-cell">No requests waiting for review.</p>}
              </div>
            </section>
          </div>
        </div>

      {/* Edit User Modal */}
      {editingUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-user-title"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '16px',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingUser(null);
          }}
        >
          <div
            className="bg-white dark:bg-[#111722] border border-[#E2E6EC] dark:border-[#1E293B] text-[#0B1F33] dark:text-[#F1F5F9] rounded-[12px] max-w-[480px] w-full shadow-2xl p-6"
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 id="edit-user-title" className="m-0 text-[1.15rem] font-bold text-[#0B1F33] dark:text-[#F1F5F9] flex items-center gap-2">
                <Pencil size={18} /> Edit Account
              </h3>
              <button
                className="icon-button"
                onClick={() => setEditingUser(null)}
                aria-label="Close edit modal"
              >
                <X size={18} />
              </button>
            </div>

            <p className="m-0 mb-4 text-[0.85rem] text-[#52606D] dark:text-[#94A3B8]">
              Updating account privileges and access status for <strong>{editingUser.email}</strong>.
            </p>

            <form onSubmit={handleSaveEdit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label className="block text-[0.8rem] font-semibold text-[#52606D] dark:text-[#94A3B8] mb-1">
                  Role
                </label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as typeof editRole)}
                  style={{ width: '100%' }}
                >
                  <option value="student">Student</option>
                  <option value="counselor">Counselor</option>
                  {isHeadAdmin && <option value="admin">Administrator</option>}
                </select>
              </div>

              {editRole === 'student' && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    Batch
                  </label>
                  <select
                    value={editBatch}
                    onChange={(e) => setEditBatch(e.target.value)}
                    style={{ width: '100%' }}
                  >
                    <option value="2022">Batch 2022</option>
                    <option value="2023">Batch 2023</option>
                    <option value="2024">Batch 2024</option>
                    <option value="2025">Batch 2025</option>
                    <option value="2026">Batch 2026</option>
                  </select>
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Department
                </label>
                <select
                  value={editDepartment}
                  onChange={(e) => setEditDepartment(e.target.value)}
                  style={{ width: '100%' }}
                >
                  <option value="Computer Science">Computer Science</option>
                  <option value="Software Engineering">Software Engineering</option>
                  <option value="Data Science">Data Science</option>
                  <option value="Artificial Intelligence">Artificial Intelligence</option>
                  <option value="Electrical Engineering">Electrical Engineering</option>
                  <option value="Business Administration">Business Administration</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Status &amp; Login Access
                </label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as typeof editStatus)}
                  disabled={editingUser.email.toLowerCase() === (user?.email || '').toLowerCase()}
                  style={{ width: '100%' }}
                >
                  <option value="authorized">Authorized (Active — User can log in)</option>
                  <option value="revoked">Revoked (Disabled — Login blocked)</option>
                </select>
                <p style={{ margin: '4px 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                  {editingUser.email.toLowerCase() === (user?.email || '').toLowerCase()
                    ? 'You cannot revoke your own active administrator account.'
                    : 'Switching status to Authorized immediately re-activates the account and allows login.'}
                </p>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Reset Password (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Enter new password to change"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  style={{ width: '100%' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  className="button-secondary"
                  onClick={() => setEditingUser(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button-primary"
                  disabled={savingEdit}
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
}