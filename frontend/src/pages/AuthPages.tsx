import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client';
import { useAuthStore, type AuthUser } from '../store/authStore';
import { BrandLogo } from '../components/BrandLogo';

type AuthResponse = { access_token: string; user: AuthUser };

export function LoginPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((state) => state.setSession);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post<AuthResponse>('/auth/login', { email: email.trim(), password });
      setSession(data.access_token, data.user);
      const targetPath = data.user.role === 'super_admin' ? '/super/models' : data.user.role === 'admin' ? '/admin/access' : data.user.role === 'counselor' ? '/counselor' : '/dashboard';
      navigate(targetPath);
    } catch (err: unknown) {
      const res = (err as { response?: { data?: { message?: string; detail?: string } } })?.response?.data;
      const msg = res?.message || res?.detail || 'Unable to sign in with those details.';
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to your NexCareer account.">
      <form className="form-stack" onSubmit={submit}>
        <label>Email<input autoComplete="email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <label>
          Password
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <input
              autoComplete="current-password"
              type={showPassword ? 'text' : 'password'}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              style={{ width: '100%', paddingRight: '2.5rem' }}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              style={{
                position: 'absolute',
                right: '0.75rem',
                background: 'transparent',
                border: 'none',
                color: '#64748b',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                padding: 0,
              }}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              title={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </label>
        <button className="button-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <div className="form-links"><Link to="/forgot-password">Forgot password?</Link><Link to="/register">Create account</Link></div>
      </form>
    </AuthShell>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '', full_name: '', roll_no: '' });
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post<{ status: string }>('/auth/register', form);
      navigate(data.status === 'pending_approval' ? '/pending-approval' : '/login');
      if (data.status === 'registered') toast.success('Account created. Sign in to continue.');
    } catch {
      toast.error('Unable to create the account. Check the details and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Create your account" subtitle="Use your university email to request access.">
      <form className="form-stack" onSubmit={submit}>
        <label>Full name<input required maxLength={120} value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} /></label>
        <label>University email<input autoComplete="email" type="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
        <label>Roll number<input required value={form.roll_no} onChange={(event) => setForm({ ...form, roll_no: event.target.value })} /></label>
        <label>Password<input autoComplete="new-password" type="password" minLength={12} required value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></label>
        <button className="button-primary" disabled={busy}>{busy ? 'Submitting…' : 'Request access'}</button>
        <div className="form-links"><span>Already registered?</span><Link to="/login">Sign in</Link></div>
      </form>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.post('/auth/forgot-password', { email });
      setSent(true);
    } catch {
      toast.error('Password reset could not be requested.');
    }
  }
  return (
    <AuthShell title="Reset password" subtitle="We’ll email a single-use reset token if the account exists.">
      {sent ? <p className="status-note">If that account exists, reset instructions have been sent.</p> : (
        <form className="form-stack" onSubmit={submit}>
          <label>Email<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <button className="button-primary">Send reset instructions</button>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.post('/auth/reset-password', { token, new_password: password });
      toast.success('Password updated. Sign in with the new password.');
      navigate('/login');
    } catch {
      toast.error('The reset token is invalid or expired.');
    }
  }
  return (
    <AuthShell title="Choose a new password" subtitle="Enter the single-use token from your email.">
      <form className="form-stack" onSubmit={submit}>
        <label>Reset token<input required minLength={20} value={token} onChange={(event) => setToken(event.target.value)} /></label>
        <label>New password<input type="password" autoComplete="new-password" required minLength={12} value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        <button className="button-primary">Update password</button>
      </form>
    </AuthShell>
  );
}

export function PendingApprovalPage() {
  return <AuthShell title="Request received" subtitle="An administrator must authorize your account before you can sign in."><Link className="text-link" to="/login">Return to sign in</Link></AuthShell>;
}

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <main className="auth-page">
      <section className="auth-panel">
        <div className="brand-lockup">
          <BrandLogo variant="full" size="lg" />
        </div>
        <p className="eyebrow">CAREER DEVELOPMENT PORTAL</p>
        <h1>{title}</h1><p className="auth-subtitle">{subtitle}</p>{children}
      </section>
      <aside className="auth-aside"><span className="aside-index">01 / UNIVERSITY CAREER SERVICES</span><p>Build a clearer route from your studies to the work you want to do.</p><span className="aside-rule" /></aside>
    </main>
  );
}