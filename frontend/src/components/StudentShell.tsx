import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { QuickEntityResults } from './QuickEntityResults';
import {
  BookOpen,
  ClipboardCheck,
  Command,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareHeart,
  Moon,
  Pin,
  PinOff,
  Search,
  SlidersHorizontal,
  Sun,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuthStore } from '../store/authStore';
import { useThemeStore } from '../store/themeStore';

type NavKey =
  | 'dashboard'
  | 'profile'
  | 'interests'
  | 'career'
  | 'recommendations'
  | 'assessments'
  | 'counseling'
  | 'market';

const NAV_ITEMS: { key: NavKey; label: string; to: string; icon: typeof LayoutDashboard; description: string }[] = [
  { key: 'dashboard', label: 'Overview', to: '/dashboard', icon: LayoutDashboard, description: 'Career roadmap home & next steps' },
  { key: 'profile', label: 'Profile', to: '/profile', icon: UserCheck, description: 'Academic dossier, courses & resume' },
  { key: 'interests', label: 'Interests', to: '/interests', icon: SlidersHorizontal, description: 'Domain affinities & focus weights' },
  { key: 'career', label: 'Career paths', to: '/career', icon: Compass, description: 'AI career matches & skill gap analysis' },
  { key: 'recommendations', label: 'Electives', to: '/recommendations', icon: BookOpen, description: 'Recommended courses & enrollment' },
  { key: 'assessments', label: 'Assessments', to: '/assessments', icon: ClipboardCheck, description: 'Technical skill evaluations' },
  { key: 'counseling', label: 'Counselor', to: '/counseling', icon: MessageSquareHeart, description: 'Advisor sessions, notes & chat' },
  { key: 'market', label: 'Market', to: '/market', icon: TrendingUp, description: 'Hiring demand & salary trends' },
];

const PAGE_LABELS: Record<string, string> = {
  dashboard: 'Overview',
  profile: 'Academic Profile',
  interests: 'Career Interests',
  career: 'Career Paths',
  recommendations: 'Recommended Electives',
  assessments: 'Skill Assessments',
  counseling: 'Counselor Workspace',
  market: 'Market Intelligence',
};

export function StudentShell({ active, children }: { active: string; children: ReactNode }) {
  const user = useAuthStore((state) => state.user);
  const clearSession = useAuthStore((state) => state.clearSession);
  const { theme, toggleTheme } = useThemeStore();
  const navigate = useNavigate();

  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('nexcareer_sidebar_pinned') === '1';
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');

  const expanded = hovered || pinned;

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('nexcareer_sidebar_pinned', pinned ? '1' : '0');
    }
  }, [pinned]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
        setCmdQuery('');
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
        setMobileOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  async function signOut() {
    await api.post('/auth/logout').catch(() => undefined);
    clearSession();
  }

  const studentIdCode = (() => {
    const emailPrefix = (user?.email || '').split('@')[0]?.toUpperCase();
    if (emailPrefix && /^F\d+/.test(emailPrefix)) return emailPrefix;
    return (user?.full_name || 'Student')
      .split(/\s+/)
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  })();

  const studentSubtitle = [
    user?.department || 'BS CS',
    user?.batch ? `'${String(user.batch).slice(-2)}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const pageTitle = PAGE_LABELS[active] || 'Student Portal';

  const filteredCmds = NAV_ITEMS.filter(
    (item) =>
      item.label.toLowerCase().includes(cmdQuery.toLowerCase()) ||
      item.description.toLowerCase().includes(cmdQuery.toLowerCase())
  );

  const sidebarContent = (isExpanded: boolean, isMobile = false) => (
    <div className="flex h-full flex-col justify-between select-none">
      {/* Top: Brand Logo + Pin Toggle */}
      <div>
        <div className="h-[56px] flex items-center justify-between px-3.5 border-b border-[#E2E6EC] dark:border-[#1E293B]">
          <Link
            to="/dashboard"
            onClick={() => isMobile && setMobileOpen(false)}
            className="flex items-center overflow-hidden shrink-0"
            title="NexCareer Overview"
          >
            {isExpanded ? (
              <img
                src="/logo.png"
                alt="NexCareer"
                className="h-[32px] w-auto object-contain block"
              />
            ) : (
              <img
                src="/logo-icon.png"
                alt="NexCareer"
                className="h-[32px] w-[32px] object-contain block mx-auto"
              />
            )}
          </Link>

          {isExpanded && !isMobile && (
            <button
              type="button"
              onClick={() => setPinned((p) => !p)}
              title={pinned ? 'Unpin sidebar' : 'Pin sidebar open'}
              aria-label={pinned ? 'Unpin sidebar' : 'Pin sidebar open'}
              className="h-7 w-7 rounded-md flex items-center justify-center text-[#52606D] dark:text-[#94A3B8] hover:bg-[#F0F4F8] dark:hover:bg-[#161E2E] hover:text-[#0B1F33] dark:hover:text-[#F1F5F9] transition-colors cursor-pointer border-0 bg-transparent"
            >
              {pinned ? <PinOff size={15} /> : <Pin size={15} />}
            </button>
          )}
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="h-8 w-8 rounded-md flex items-center justify-center text-[#52606D] dark:text-[#94A3B8] hover:bg-[#F0F4F8] dark:hover:bg-[#161E2E] border-0 bg-transparent cursor-pointer"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* 8 Navigation Routes */}
        <nav className="relative py-3 px-2 space-y-1" aria-label="Student navigation">
          {NAV_ITEMS.findIndex((i) => i.key === active) >= 0 && (
            <span
              aria-hidden="true"
              className="absolute left-2 w-[3px] h-[24px] rounded-r-full bg-[#0F4C81] dark:bg-[#2563EB] pointer-events-none z-10"
              style={{
                top: `${12 + NAV_ITEMS.findIndex((i) => i.key === active) * 44 + 8}px`,
                transition: 'top 200ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          )}
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.key;
            return (
              <Link
                key={item.key}
                to={item.to}
                onClick={() => isMobile && setMobileOpen(false)}
                title={!isExpanded ? item.label : undefined}
                className={`relative flex items-center gap-3 h-[40px] rounded-[8px] px-3 text-[0.875rem] font-medium transition-colors duration-150 ${
                  isActive
                    ? 'bg-[#0F4C81]/[0.08] dark:bg-[#2563EB]/[0.15] text-[#0F4C81] dark:text-[#60A5FA] font-semibold'
                    : 'text-[#52606D] dark:text-[#94A3B8] hover:bg-[#F0F4F8] dark:hover:bg-[#161E2E] hover:text-[#0B1F33] dark:hover:text-[#F1F5F9]'
                }`}
              >
                <Icon size={20} strokeWidth={isActive ? 2.1 : 1.75} className="shrink-0" />
                {isExpanded && (
                  <span className="sp-nav-label truncate whitespace-nowrap">{item.label}</span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom: Theme Toggle + Student Profile Footer */}
      <div className="p-2 border-t border-[#E2E6EC] dark:border-[#1E293B] space-y-1.5">
        <button
          type="button"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'}
          className="w-full flex items-center gap-3 h-[38px] rounded-[8px] px-3 text-[0.8125rem] font-medium text-[#52606D] dark:text-[#94A3B8] hover:bg-[#F0F4F8] dark:hover:bg-[#161E2E] hover:text-[#0B1F33] dark:hover:text-[#F1F5F9] transition-colors cursor-pointer border-0 bg-transparent"
        >
          {theme === 'dark' ? (
            <Sun size={18} className="shrink-0 text-[#F59E0B]" />
          ) : (
            <Moon size={18} className="shrink-0 text-[#0F4C81]" />
          )}
          {isExpanded && (
            <span className="truncate whitespace-nowrap">
              {theme === 'dark' ? 'Light mode' : 'Dark mode'}
            </span>
          )}
        </button>

        <div className="flex items-center justify-between gap-2 rounded-[8px] px-2.5 py-2 bg-[#FAF9F6] dark:bg-[#0B0F17] border border-[#E2E6EC] dark:border-[#1E293B]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="h-8 w-8 rounded-full bg-[#0F4C81] dark:bg-[#2563EB] text-white text-[0.6875rem] font-bold flex items-center justify-center shrink-0 tabular-nums"
              title={user?.full_name || studentIdCode}
            >
              {studentIdCode.slice(0, 3)}
            </div>
            {isExpanded && (
              <div className="min-w-0">
                <div className="text-[0.8125rem] font-semibold text-[#0B1F33] dark:text-[#F1F5F9] truncate tabular-nums">
                  {user?.full_name || studentIdCode}
                </div>
                <div className="text-[0.6875rem] text-[#52606D] dark:text-[#94A3B8] truncate tabular-nums">
                  {studentIdCode} · {studentSubtitle}
                </div>
              </div>
            )}
          </div>
          {isExpanded && (
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label="Sign out"
              title="Sign out"
              className="h-7 w-7 rounded-md flex items-center justify-center text-[#52606D] dark:text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEE2E2]/60 dark:hover:bg-[#7F1D1D]/30 transition-colors shrink-0 border-0 bg-transparent cursor-pointer"
            >
              <LogOut size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="student-portal-layout min-h-screen flex bg-[#FAF9F6] dark:bg-[#0B0F17] text-[#0B1F33] dark:text-[#F1F5F9] transition-colors duration-150"
      style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
    >
      {/* Desktop Hover-Expandable Sidebar */}
      <aside
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          width: expanded ? '248px' : '68px',
          transition: 'width 200ms cubic-bezier(0.2, 0, 0, 1)',
        }}
        className="hidden lg:block fixed top-0 left-0 bottom-0 z-30 bg-white dark:bg-[#111722] border-r border-[#E2E6EC] dark:border-[#1E293B] shadow-[0_1px_3px_rgba(11,31,51,0.04)] overflow-hidden"
      >
        {sidebarContent(expanded)}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0B1F33]/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-[248px] h-full bg-white dark:bg-[#111722] border-r border-[#E2E6EC] dark:border-[#1E293B]">
            {sidebarContent(true, true)}
          </aside>
        </div>
      )}

      {/* Desktop left spacer matches pinned/collapsed sidebar cleanly via CSS media query */}
      <style>{`
        @media (min-width: 1024px) {
          .student-main-column {
            margin-left: ${expanded ? '248px' : '68px'};
            transition: margin-left 200ms cubic-bezier(0.2, 0, 0, 1);
          }
        }
      `}</style>

      <div className="student-main-column flex-1 min-w-0 flex flex-col">
        {/* Top Utility Strip (56px height) */}
        <header className="sticky top-0 z-20 h-[56px] px-4 sm:px-7 bg-white/95 dark:bg-[#111722]/95 backdrop-blur-sm border-b border-[#E2E6EC] dark:border-[#1E293B] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden h-8 w-8 rounded-md flex items-center justify-center text-[#0B1F33] dark:text-[#F1F5F9] border border-[#E2E6EC] dark:border-[#1E293B] bg-white dark:bg-[#111722] cursor-pointer"
            >
              <Menu size={17} />
            </button>
            <div className="flex items-center gap-2 text-[0.8125rem] truncate">
              <span className="text-[#829AB1] dark:text-[#64748B] font-medium hidden sm:inline">
                NexCareer
              </span>
              <span className="text-[#CBD2D9] dark:text-[#334155] hidden sm:inline">/</span>
              <span className="font-semibold text-[#0B1F33] dark:text-[#F1F5F9] truncate">
                {pageTitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Quick Search / Command Trigger (⌘K) */}
            <button
              type="button"
              onClick={() => {
                setCmdOpen(true);
                setCmdQuery('');
              }}
              className="h-8 px-2.5 rounded-[7px] border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] hover:border-[#CBD2D9] dark:hover:border-[#334155] text-[#52606D] dark:text-[#94A3B8] text-[0.75rem] font-medium flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Search size={13} />
              <span className="hidden sm:inline">Quick jump</span>
              <kbd className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[0.6875rem] font-mono bg-white dark:bg-[#111722] border border-[#E2E6EC] dark:border-[#1E293B] text-[#52606D] dark:text-[#94A3B8]">
                <Command size={10} />K
              </kbd>
            </button>

            {/* Theme Switcher Pill */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="h-8 px-2.5 rounded-[7px] border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] hover:border-[#CBD2D9] dark:hover:border-[#334155] text-[#0B1F33] dark:text-[#F1F5F9] text-[0.75rem] font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <>
                  <Sun size={13} className="text-[#F59E0B]" />
                  <span className="hidden md:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon size={13} className="text-[#0F4C81]" />
                  <span className="hidden md:inline">Dark</span>
                </>
              )}
            </button>

            {/* Subtle Disclaimer Badge */}
            <span
              className="hidden xl:inline-flex items-center gap-1.5 rounded-full border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] px-2.5 py-1 text-[0.6875rem] font-medium text-[#52606D] dark:text-[#94A3B8]"
              title="NexCareer provides guidance; it does not guarantee job placement or replace human counselors."
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#4CB034]" />
              Guidance only · Not a guarantee
            </span>
          </div>
        </header>

        {/* Main Content Area */}
        <main key={active} className="student-content sp-route-stage w-full flex-1">{children}</main>
      </div>

      {/* Command Palette (⌘K) */}
      {cmdOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4 bg-[#0B1F33]/40 dark:bg-black/60 backdrop-blur-[1px]"
          onClick={() => setCmdOpen(false)}
        >
          <div
            className="w-full max-w-[460px] rounded-xl border border-[#E2E6EC] dark:border-[#1E293B] bg-white dark:bg-[#111722] shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 px-3.5 h-[46px] border-b border-[#E2E6EC] dark:border-[#1E293B]">
              <Search size={16} className="text-[#829AB1] dark:text-[#64748B]" />
              <input
                autoFocus
                type="text"
                placeholder="Jump to a student portal section…"
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                className="flex-1 bg-transparent border-0 text-[0.875rem] text-[#0B1F33] dark:text-[#F1F5F9] placeholder:text-[#829AB1] dark:placeholder:text-[#64748B] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCmdOpen(false)}
                className="text-[0.6875rem] font-mono px-1.5 py-0.5 rounded border border-[#E2E6EC] dark:border-[#1E293B] text-[#829AB1] bg-transparent cursor-pointer"
              >
                ESC
              </button>
            </div>
            <div className="max-h-[320px] overflow-y-auto p-1.5 space-y-0.5">
              {filteredCmds.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setCmdOpen(false);
                      navigate(item.to);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[8px] text-left hover:bg-[#F0F4F8] dark:hover:bg-[#161E2E] transition-colors border-0 bg-transparent cursor-pointer"
                  >
                    <Icon size={17} className="text-[#0F4C81] dark:text-[#60A5FA] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[0.875rem] font-medium text-[#0B1F33] dark:text-[#F1F5F9]">
                        {item.label}
                      </div>
                      <div className="text-[0.75rem] text-[#52606D] dark:text-[#94A3B8] truncate">
                        {item.description}
                      </div>
                    </div>
                  </button>
                );
              })}
              {filteredCmds.length === 0 && cmdQuery.trim().length < 2 && (
                <div className="py-6 text-center text-[0.8125rem] text-[#829AB1] dark:text-[#64748B]">
                  No matching views found.
                </div>
              )}
              <QuickEntityResults query={cmdQuery} onSelect={() => setCmdOpen(false)} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
