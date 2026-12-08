import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  GraduationCap,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client';
import { useAuthStore, type AuthUser } from '../store/authStore';
import { BrandLogo } from '../components/BrandLogo';

type AuthResponse = { access_token: string; user: AuthUser };

const INPUT_CLASS =
  'h-[44px] w-full rounded-[8px] border border-[#CBD2D9] bg-white px-3.5 text-[0.9375rem] text-[#0B1F33] placeholder:text-[#829AB1] transition-all duration-150 focus:border-[1.5px] focus:border-[#0F4C81] focus:outline-none focus:ring-[3px] focus:ring-[#0F4C81]/12';

const LABEL_CLASS = 'block text-[0.8125rem] font-medium text-[#0B1F33] mb-1.5';

const PRIMARY_BTN_CLASS =
  'h-[44px] w-full rounded-[7px] border border-[#0A365C] bg-[#0F4C81] hover:bg-[#0A365C] active:scale-[0.99] text-white text-[0.9375rem] font-semibold tracking-[-0.01em] shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] transition-all duration-150 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer';

export function LoginPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((state) => state.setSession);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post<AuthResponse>('/auth/login', {
        email: email.trim(),
        password,
      });
      setSession(data.access_token, data.user);
      const targetPath =
        data.user.role === 'super_admin'
          ? '/super/models'
          : data.user.role === 'admin'
          ? '/admin/access'
          : data.user.role === 'counselor'
          ? '/counselor'
          : '/dashboard';
      navigate(targetPath);
    } catch (err: unknown) {
      const res = (
        err as { response?: { data?: { message?: string; detail?: string } } }
      )?.response?.data;
      const msg = res?.message || res?.detail || 'Unable to sign in with those details.';
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  function handleUniversitySsoHint() {
    emailInputRef.current?.focus();
    toast('Enter your @nu.edu.pk university email and password to sign in.', {
      icon: '🎓',
    });
  }

  return (
    <AuthShell
      title="Sign in to NexCareer"
      subtitle="Access your student career roadmap, skill diagnostics, and verified employer roles."
    >
      <form className="space-y-4" onSubmit={submit}>
        <div>
          <label className={LABEL_CLASS} htmlFor="login-email">
            Email address
          </label>
          <input
            ref={emailInputRef}
            id="login-email"
            autoComplete="email"
            type="email"
            required
            placeholder="name@nu.edu.pk"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-[0.8125rem] font-medium text-[#0B1F33]" htmlFor="login-password">
              Password
            </label>
            <Link
              to="/forgot-password"
              className="text-[0.8125rem] font-medium text-[#0F4C81] hover:text-[#0A365C] transition-colors duration-150"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative flex items-center">
            <input
              id="login-password"
              autoComplete="current-password"
              type={showPassword ? 'text' : 'password'}
              required
              placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={`${INPUT_CLASS} pr-10`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-3 flex items-center justify-center text-[#829AB1] hover:text-[#52606D] transition-colors duration-150 bg-transparent border-0 p-0 cursor-pointer"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              title={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff size={17} strokeWidth={1.8} /> : <Eye size={17} strokeWidth={1.8} />}
            </button>
          </div>
        </div>

        <div className="pt-1">
          <button type="submit" className={PRIMARY_BTN_CLASS} disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </div>

        <div className="relative flex items-center py-1.5">
          <div className="flex-grow border-t border-[#E2E6EC]" />
          <span className="mx-3 flex-shrink text-[0.75rem] font-medium uppercase tracking-wider text-[#829AB1]">
            or
          </span>
          <div className="flex-grow border-t border-[#E2E6EC]" />
        </div>

        <button
          type="button"
          onClick={handleUniversitySsoHint}
          className="h-[44px] w-full rounded-[8px] border border-[#CBD2D9] bg-white hover:bg-[#F8F9FA] text-[#0B1F33] text-[0.875rem] font-medium flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
        >
          <Building2 size={16} className="text-[#0F4C81]" />
          Continue with University Email / SSO
        </button>

        <div className="pt-2 flex items-center justify-between text-[0.8125rem] text-[#52606D]">
          <span>New to NexCareer?</span>
          <Link
            to="/register"
            className="font-semibold text-[#0F4C81] hover:text-[#0A365C] transition-colors duration-150"
          >
            Create an account
          </Link>
        </div>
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
    <AuthShell
      title="Create your account"
      subtitle="Use your university email to request access to your career roadmap."
    >
      <form className="space-y-4" onSubmit={submit}>
        <div>
          <label className={LABEL_CLASS}>Full name</label>
          <input
            required
            maxLength={120}
            placeholder="e.g. Ayesha Khan"
            value={form.full_name}
            onChange={(event) => setForm({ ...form, full_name: event.target.value })}
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>University email</label>
          <input
            autoComplete="email"
            type="email"
            required
            placeholder="name@nu.edu.pk"
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>Roll number</label>
          <input
            required
            placeholder="e.g. 22F-3411"
            value={form.roll_no}
            onChange={(event) => setForm({ ...form, roll_no: event.target.value })}
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>Password</label>
          <input
            autoComplete="new-password"
            type="password"
            minLength={12}
            required
            placeholder="Minimum 12 characters"
            value={form.password}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
            className={INPUT_CLASS}
          />
        </div>
        <button type="submit" className={PRIMARY_BTN_CLASS} disabled={busy}>
          {busy ? 'Submitting…' : 'Request access'}
        </button>
        <div className="pt-2 flex items-center justify-between text-[0.8125rem] text-[#52606D]">
          <span>Already registered?</span>
          <Link
            to="/login"
            className="font-semibold text-[#0F4C81] hover:text-[#0A365C] transition-colors duration-150"
          >
            Sign in
          </Link>
        </div>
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
    <AuthShell
      title="Reset password"
      subtitle="We’ll email a single-use reset token if the account exists."
    >
      {sent ? (
        <div className="rounded-[8px] border border-[#E2E6EC] bg-white p-4 text-[0.875rem] text-[#0B1F33]">
          If that account exists, reset instructions have been sent.
          <div className="mt-3">
            <Link to="/login" className="font-semibold text-[#0F4C81] hover:text-[#0A365C]">
              Return to sign in
            </Link>
          </div>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={submit}>
          <div>
            <label className={LABEL_CLASS}>Email</label>
            <input
              type="email"
              autoComplete="email"
              required
              placeholder="name@nu.edu.pk"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <button type="submit" className={PRIMARY_BTN_CLASS}>
            Send reset instructions
          </button>
          <div className="pt-1 text-right text-[0.8125rem]">
            <Link to="/login" className="font-medium text-[#0F4C81] hover:text-[#0A365C]">
              Back to sign in
            </Link>
          </div>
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
    <AuthShell
      title="Choose a new password"
      subtitle="Enter the single-use token from your email."
    >
      <form className="space-y-4" onSubmit={submit}>
        <div>
          <label className={LABEL_CLASS}>Reset token</label>
          <input
            required
            minLength={20}
            value={token}
            onChange={(event) => setToken(event.target.value)}
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>New password</label>
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={INPUT_CLASS}
          />
        </div>
        <button type="submit" className={PRIMARY_BTN_CLASS}>
          Update password
        </button>
      </form>
    </AuthShell>
  );
}

export function PendingApprovalPage() {
  return (
    <AuthShell
      title="Request received"
      subtitle="An administrator must authorize your account before you can sign in."
    >
      <Link
        className="inline-flex items-center text-[0.875rem] font-semibold text-[#0F4C81] hover:text-[#0A365C]"
        to="/login"
      >
        Return to sign in
      </Link>
    </AuthShell>
  );
}

const SLIDE_DURATION_MS = 6000;
const TOTAL_SLIDES = 4;

function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const [activeSlide, setActiveSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [barReady, setBarReady] = useState(false);

  // Trigger smooth progress bar fill (0% -> target%) whenever activeSlide changes
  useEffect(() => {
    setBarReady(false);
    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(() => setBarReady(true));
    });
    return () => cancelAnimationFrame(raf);
  }, [activeSlide]);

  // Auto-advance every 6 seconds unless hovered
  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % TOTAL_SLIDES);
    }, SLIDE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [paused, activeSlide]);

  // Keyboard Left / Right arrow support
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft') {
        setActiveSlide((prev) => (prev - 1 + TOTAL_SLIDES) % TOTAL_SLIDES);
      } else if (e.key === 'ArrowRight') {
        setActiveSlide((prev) => (prev + 1) % TOTAL_SLIDES);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const goPrev = () => setActiveSlide((prev) => (prev - 1 + TOTAL_SLIDES) % TOTAL_SLIDES);
  const goNext = () => setActiveSlide((prev) => (prev + 1) % TOTAL_SLIDES);

  return (
    <main
      className="min-h-screen w-full bg-[#FAF9F6] text-[#0B1F33] grid grid-cols-1 lg:grid-cols-[45%_55%]"
      style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
    >
      <style>{`
        @keyframes nxFadeUp {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes nxSlideIn {
          from { opacity: 0; transform: translateX(12px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes nxPillProgress {
          from { transform: scaleX(0); }
          to { transform: scaleX(1); }
        }
        .nx-mount-1 { animation: nxFadeUp 220ms cubic-bezier(0.22, 1, 0.36, 1) both; }
        .nx-mount-2 { animation: nxFadeUp 280ms cubic-bezier(0.22, 1, 0.36, 1) 60ms both; }
        .nx-slide-enter { animation: nxSlideIn 450ms cubic-bezier(0.22, 1, 0.36, 1) both; }
      `}</style>

      {/* Left Column (45%): Clean Stationary Auth Workspace */}
      <section className="flex flex-col justify-between bg-[#FAF9F6] px-6 py-8 sm:px-12 lg:px-14 xl:px-20">
        <div className="pt-1 nx-mount-1">
          <BrandLogo variant="full" size="lg" />
        </div>

        <div className="w-full max-w-[400px] mx-auto my-auto py-10 nx-mount-2">
          <div className="rounded-xl border border-[#E2E6EC] bg-white p-7 sm:p-8 shadow-[0_1px_3px_rgba(11,31,51,0.04)]">
            <h1
              className="text-[1.625rem] font-bold text-[#0B1F33] leading-tight mb-2"
              style={{
                fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
                letterSpacing: '-0.025em',
              }}
            >
              {title}
            </h1>
            <p className="text-[0.875rem] leading-relaxed text-[#52606D] mb-6">
              {subtitle}
            </p>
            {children}
          </div>
        </div>

        <div className="text-[0.75rem] text-[#829AB1]">
          NexCareer University Career Services · Academic &amp; Placement Portal
        </div>
      </section>

      {/* Right Column (55%): Animated Showcase Slider */}
      <aside className="hidden lg:flex flex-col justify-center bg-[#F2F5F9] border-l border-[#DCE3EC] px-12 xl:px-20 py-12">
        <div
          className="w-full max-w-[540px] mx-auto"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          {/* Active Slide Content */}
          <div key={activeSlide} className="nx-slide-enter min-h-[370px] flex flex-col justify-center">
            {activeSlide === 0 && (
              <div className="space-y-4">
                <p className="text-[0.75rem] font-semibold uppercase tracking-[0.08em] text-[#0F4C81]">
                  Semantic Career Alignment
                </p>
                <h2
                  className="text-[1.375rem] font-bold text-[#0B1F33] leading-snug"
                  style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", letterSpacing: '-0.02em' }}
                >
                  Map your coursework and GitHub projects to verified engineering roles.
                </h2>

                <div className="rounded-xl border border-[#E2E6EC] bg-white p-6 shadow-[0_2px_6px_rgba(11,31,51,0.04),0_12px_28px_rgba(11,31,51,0.05)]">
                  <div className="flex items-start justify-between gap-4 mb-4">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-[#0F4C81]/10 border border-[#0F4C81]/15 flex items-center justify-center text-[0.8125rem] font-bold text-[#0F4C81]">
                        AK
                      </div>
                      <div>
                        <div className="text-[0.875rem] font-semibold text-[#0B1F33]">Ayesha Khan</div>
                        <div className="text-[0.75rem] text-[#52606D] tabular-nums">
                          BS Computer Science &apos;26 · Semester 8
                        </div>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#4CB034]/12 border border-[#4CB034]/25 px-2.5 py-1 text-[0.75rem] font-semibold text-[#338221] tabular-nums">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#4CB034]" />
                      94% Skill Match
                    </span>
                  </div>

                  <div className="mb-3">
                    <div className="text-[0.75rem] font-medium text-[#52606D] mb-0.5">
                      Primary Alignment
                    </div>
                    <div
                      className="text-[1.25rem] font-bold text-[#0B1F33]"
                      style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", letterSpacing: '-0.02em' }}
                    >
                      Full-Stack Software Engineer
                    </div>
                  </div>

                  <div className="mb-4">
                    <div className="h-2 w-full rounded-full bg-[#E2E6EC] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#4CB034]"
                        style={{
                          width: barReady ? '94%' : '0%',
                          transition: 'width 650ms cubic-bezier(0.22, 1, 0.36, 1)',
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 mb-4">
                    {['React', 'TypeScript', 'Node.js', 'PostgreSQL', 'System Design'].map((skill) => (
                      <span
                        key={skill}
                        className="inline-flex items-center rounded-[6px] bg-[#0F4C81]/8 border border-[#0F4C81]/15 px-2.5 py-1 text-[0.75rem] font-medium text-[#0F4C81]"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-[#E2E6EC] flex items-center justify-between text-[0.75rem] text-[#52606D]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#0B1F33]">
                      <CheckCircle2 size={14} className="text-[#4CB034]" />
                      Skill Diagnostics Verified
                    </span>
                    <span className="tabular-nums">3 Matched Electives</span>
                  </div>
                </div>
              </div>
            )}

            {activeSlide === 1 && (
              <div className="space-y-4">
                <p className="text-[0.75rem] font-semibold uppercase tracking-[0.08em] text-[#0F4C81]">
                  AI/ML &amp; Systems Specialization
                </p>
                <h2
                  className="text-[1.375rem] font-bold text-[#0B1F33] leading-snug"
                  style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", letterSpacing: '-0.02em' }}
                >
                  Identify high-leverage electives that close real technical skill gaps.
                </h2>

                <div className="rounded-xl border border-[#E2E6EC] bg-white p-6 shadow-[0_2px_6px_rgba(11,31,51,0.04),0_12px_28px_rgba(11,31,51,0.05)]">
                  <div className="flex items-start justify-between gap-4 mb-4">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-[#0F4C81]/10 border border-[#0F4C81]/15 flex items-center justify-center text-[0.8125rem] font-bold text-[#0F4C81]">
                        BA
                      </div>
                      <div>
                        <div className="text-[0.875rem] font-semibold text-[#0B1F33]">Bilal Ahmed</div>
                        <div className="text-[0.75rem] text-[#52606D] tabular-nums">
                          BS Artificial Intelligence &apos;26 · Semester 7
                        </div>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#4CB034]/12 border border-[#4CB034]/25 px-2.5 py-1 text-[0.75rem] font-semibold text-[#338221] tabular-nums">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#4CB034]" />
                      91% Skill Match
                    </span>
                  </div>

                  <div className="mb-3">
                    <div className="text-[0.75rem] font-medium text-[#52606D] mb-0.5">
                      Primary Alignment
                    </div>
                    <div
                      className="text-[1.25rem] font-bold text-[#0B1F33]"
                      style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", letterSpacing: '-0.02em' }}
                    >
                      Applied AI / ML Engineer
                    </div>
                  </div>

                  <div className="mb-4">
                    <div className="h-2 w-full rounded-full bg-[#E2E6EC] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#4CB034]"
                        style={{
                          width: barReady ? '91%' : '0%',
                          transition: 'width 650ms cubic-bezier(0.22, 1, 0.36, 1)',
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 mb-4">
                    {['Python', 'PyTorch', 'FastAPI', 'RAG / ChromaDB', 'Docker'].map((skill) => (
                      <span
                        key={skill}
                        className="inline-flex items-center rounded-[6px] bg-[#0F4C81]/8 border border-[#0F4C81]/15 px-2.5 py-1 text-[0.75rem] font-medium text-[#0F4C81]"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-[#E2E6EC] flex items-center gap-2 text-[0.75rem] font-medium text-[#338221] tabular-nums">
                    <TrendingUp size={14} className="text-[#4CB034] shrink-0" />
                    <span>+12% readiness via <span className="font-mono">CS-4041</span> Natural Language Processing</span>
                  </div>
                </div>
              </div>
            )}

            {activeSlide === 2 && (
              <div className="space-y-4">
                <p className="text-[0.75rem] font-semibold uppercase tracking-[0.08em] text-[#0F4C81]">
                  Faculty Counselor &amp; Cohort Sync
                </p>
                <h2
                  className="text-[1.375rem] font-bold text-[#0B1F33] leading-snug"
                  style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", letterSpacing: '-0.02em' }}
                >
                  Structured mentorship backed by live academic and diagnostic telemetry.
                </h2>

                <div className="rounded-xl border border-[#E2E6EC] bg-white p-6 shadow-[0_2px_6px_rgba(11,31,51,0.04),0_12px_28px_rgba(11,31,51,0.05)]">
                  <div className="flex items-start justify-between gap-4 mb-5">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-[#0F4C81]/10 border border-[#0F4C81]/15 flex items-center justify-center text-[#0F4C81]">
                        <UserCheck size={18} />
                      </div>
                      <div>
                        <div className="text-[0.9375rem] font-semibold text-[#0B1F33]">
                          Faculty Advising Bridge
                        </div>
                        <div className="text-[0.75rem] text-[#52606D]">
                          Connected to Departmental Advisors
                        </div>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#4CB034]/12 border border-[#4CB034]/25 px-2.5 py-1 text-[0.75rem] font-semibold text-[#338221]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#4CB034]" />
                      Live Sync
                    </span>
                  </div>

                  <div className="space-y-2.5 mb-4">
                    {[
                      {
                        title: 'Semester 8 Readiness Check',
                        detail: 'CGPA, skill coverage & elective prerequisites verified',
                      },
                      {
                        title: 'Action Plan Assigned',
                        detail: 'Shared advisor checklist synced to student portal',
                      },
                      {
                        title: 'Pre-Meeting Brief Synced',
                        detail: 'Local AI brief generated before 1:1 advising session',
                      },
                    ].map((milestone) => (
                      <div
                        key={milestone.title}
                        className="flex items-start gap-3 rounded-[8px] border border-[#E2E6EC] bg-[#FAF9F6] px-3.5 py-2.5"
                      >
                        <CheckCircle2 size={16} className="text-[#4CB034] mt-0.5 shrink-0" />
                        <div>
                          <div className="text-[0.8125rem] font-semibold text-[#0B1F33]">
                            {milestone.title}
                          </div>
                          <div className="text-[0.75rem] text-[#52606D]">{milestone.detail}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeSlide === 3 && (
              <div className="space-y-4">
                <p className="text-[0.75rem] font-semibold uppercase tracking-[0.08em] text-[#0F4C81]">
                  Campus Placement Pulse
                </p>
                <h2
                  className="text-[1.375rem] font-bold text-[#0B1F33] leading-snug"
                  style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", letterSpacing: '-0.02em' }}
                >
                  Built for FAST-NUCES students, advisors, and verified hiring partners.
                </h2>

                <div className="rounded-xl border border-[#E2E6EC] bg-white p-6 shadow-[0_2px_6px_rgba(11,31,51,0.04),0_12px_28px_rgba(11,31,51,0.05)]">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <GraduationCap size={18} className="text-[#0F4C81]" />
                      <span className="text-[0.9375rem] font-semibold text-[#0B1F33]">
                        Institutional Overview
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[0.75rem] font-medium text-[#338221]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#4CB034]" />
                      Fall 2026 Cohort
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-3 py-4 border-y border-[#E2E6EC] mb-4">
                    <div>
                      <div className="text-[1.25rem] font-bold text-[#0B1F33] tabular-nums">140+</div>
                      <div className="text-[0.75rem] text-[#52606D]">Verified Tech Roles</div>
                    </div>
                    <div>
                      <div className="text-[1.25rem] font-bold text-[#0F4C81] tabular-nums">8+</div>
                      <div className="text-[0.75rem] text-[#52606D]">Career Tracks</div>
                    </div>
                    <div>
                      <div className="text-[1.25rem] font-bold text-[#338221] tabular-nums">100%</div>
                      <div className="text-[0.75rem] text-[#52606D]">Transcript &amp; Syllabus Aligned</div>
                    </div>
                  </div>

                  <p className="text-[0.8125rem] leading-relaxed text-[#52606D] m-0">
                    NexCareer unifies student career roadmaps, market-weighted skill diagnostics,
                    departmental elective selection, and verified alumni referrals inside a single
                    university workspace.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Controls: Pagination Pills + Prev/Next Chevrons */}
          <div className="mt-6 flex items-center justify-between">
            <div className="flex items-center gap-2" role="tablist" aria-label="Showcase slides">
              {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => {
                const isActive = idx === activeSlide;
                return (
                  <button
                    key={idx}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`Show slide ${idx + 1}`}
                    onClick={() => setActiveSlide(idx)}
                    className={`relative h-[6px] rounded-full overflow-hidden transition-all duration-300 border-0 p-0 cursor-pointer ${
                      isActive ? 'w-10 bg-[#CBD2D9]' : 'w-2.5 bg-[#CBD2D9] hover:bg-[#9AA5B1]'
                    }`}
                  >
                    {isActive && (
                      <span
                        key={`${activeSlide}-${paused ? 'paused' : 'run'}`}
                        className="absolute inset-0 origin-left bg-[#0F4C81] rounded-full"
                        style={{
                          animation: paused
                            ? 'none'
                            : `nxPillProgress ${SLIDE_DURATION_MS}ms linear forwards`,
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous slide"
                className="h-8 w-8 rounded-[7px] border border-[#DCE3EC] bg-white hover:bg-[#F8F9FA] text-[#0B1F33] flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next slide"
                className="h-8 w-8 rounded-[7px] border border-[#DCE3EC] bg-white hover:bg-[#F8F9FA] text-[#0B1F33] flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </div>
      </aside>
    </main>
  );
}
