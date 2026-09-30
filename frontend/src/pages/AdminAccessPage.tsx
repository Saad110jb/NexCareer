import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Check, LogOut, Plus, ShieldCheck, Upload, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client';
import { useAuthStore } from '../store/authStore';

type AuthorizedUser = { id: string; email: string; role: string; batch?: string; department?: string; status: string };
type SignupRequest = { id: string; email: string; full_name: string; roll_no: string; status: string };

export function AdminAccessPage() {
  const user = useAuthStore((state) => state.user);
  const clearSession = useAuthStore((state) => state.clearSession);
  const navigate = useNavigate();
  const [authorized, setAuthorized] = useState<AuthorizedUser[]>([]);
  const [requests, setRequests] = useState<SignupRequest[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'student' | 'counselor'>('student');
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [allowed, pending] = await Promise.all([
        api.get('/access/authorized?page=1&page_size=100'),
        api.get('/access/requests?status=pending&page=1&page_size=100'),
      ]);
      setAuthorized(allowed.data.items);
      setRequests(pending.data.items);
    } catch {
      toast.error('Access records could not be loaded.');
    }
  }

  useEffect(() => { void load(); }, []);
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin' && user.role !== 'super_admin') return <Navigate to="/dashboard" replace />;

  async function addAuthorized(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      await api.post('/access/authorized', { email, role });
      setEmail('');
      await load();
      toast.success('University account authorized.');
    } catch {
      toast.error('Could not authorize this email.');
    } finally {
      setBusy(false);
    }
  }

  async function review(id: string, decision: 'approve' | 'reject') {
    try {
      await api.post(`/access/requests/${id}/${decision}`, {});
      await load();
    } catch {
      toast.error(`Request could not be ${decision}d.`);
    }
  }

  async function importCsv(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const body = new FormData();
    body.append('file', file);
    try {
      const { data } = await api.post('/access/authorized/bulk', body, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success(`${data.created.length} records processed; ${data.rejected.length} rejected.`);
      await load();
    } catch {
      toast.error('CSV import failed. Check the file format and university domains.');
    } finally {
      event.target.value = '';
    }
  }

  async function revoke(record: AuthorizedUser) {
    try {
      await api.delete(`/access/authorized/${encodeURIComponent(record.email)}`);
      await load();
    } catch {
      toast.error('Access could not be revoked.');
    }
  }

  async function signOut() {
    await api.post('/auth/logout').catch(() => undefined);
    clearSession();
    navigate('/login');
  }

  return (
    <main className="admin-shell">
      <header className="admin-header">
        <div className="brand-lockup"><span className="brand-mark">N</span><span>NexCareer</span><span className="crumb">ADMIN / ACCESS</span></div>
        <nav className="admin-nav"><Link to="/admin/courses">Catalog</Link><Link to="/admin/syllabi">Syllabi</Link><button className="icon-button" onClick={() => void signOut()} aria-label="Sign out" title="Sign out"><LogOut size={18} /></button></nav>
      </header>
      <section className="admin-content">
        <div className="page-heading"><div><p className="eyebrow">IDENTITY &amp; PERMISSIONS</p><h1>Access control</h1></div><span className="role-chip"><ShieldCheck size={15} /> {user.role.replace('_', ' ')}</span></div>
        <div className="access-grid">
          <section className="content-section">
            <div className="section-heading"><div><h2>Authorized accounts</h2><p>{authorized.length} listed</p></div><label className="button-secondary file-button"><Upload size={16} /> Import CSV<input type="file" accept=".csv,text/csv" onChange={(event) => void importCsv(event)} /></label></div>
            <form className="authorize-form" onSubmit={addAuthorized}>
              <input aria-label="University email" type="email" placeholder="name@nu.edu.pk" value={email} onChange={(event) => setEmail(event.target.value)} required />
              <select aria-label="Account role" value={role} onChange={(event) => setRole(event.target.value as typeof role)}><option value="student">Student</option><option value="counselor">Counselor</option></select>
              <button className="button-primary compact" disabled={busy}><Plus size={16} /> Add</button>
            </form>
            <div className="table-wrap"><table><thead><tr><th>Email</th><th>Role</th><th>Batch / department</th><th>Status</th><th /></tr></thead><tbody>
              {authorized.map((record) => <tr key={record.id}><td>{record.email}</td><td>{record.role}</td><td>{[record.batch, record.department].filter(Boolean).join(' · ') || '—'}</td><td><span className={`status-pill ${record.status}`}>{record.status}</span></td><td><button className="icon-button danger" aria-label={`Revoke ${record.email}`} onClick={() => void revoke(record)}><X size={16} /></button></td></tr>)}
              {authorized.length === 0 && <tr><td colSpan={5} className="empty-cell">No authorized accounts yet.</td></tr>}
            </tbody></table></div>
          </section>
          <section className="content-section request-section">
            <div className="section-heading"><div><h2>Pending requests</h2><p>Review new account access</p></div><span className="count-badge">{requests.length}</span></div>
            <div className="request-list">
              {requests.map((request) => <article className="request-row" key={request.id}><div><strong>{request.full_name}</strong><span>{request.email}</span><small>{request.roll_no}</small></div><div className="request-actions"><button className="icon-button approve" aria-label={`Approve ${request.email}`} onClick={() => void review(request.id, 'approve')}><Check size={17} /></button><button className="icon-button danger" aria-label={`Reject ${request.email}`} onClick={() => void review(request.id, 'reject')}><X size={17} /></button></div></article>)}
              {requests.length === 0 && <p className="empty-cell">No requests waiting for review.</p>}
            </div>
          </section>
        </div>
      </section>
      <footer className="global-footer">NexCareer provides guidance; it does not guarantee job placement or replace human counselors.</footer>
    </main>
  );
}