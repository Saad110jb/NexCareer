/**
 * NexCareer — Super Admin pages (Phase 11).
 *
 * Pages:
 *  - SuperAdminModelsPage   /super/models
 *  - SuperAdminScraperPage  /super/scraper
 *  - SuperAdminSystemPage   /super/system
 */
import type { FormEvent, ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, Bell, Brain, Check, Copy, LogOut, Play, RefreshCw, Send, ShieldCheck, Terminal, Unlock, UserPlus } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client';
import { useAuthStore } from '../store/authStore';

// ── Types ─────────────────────────────────────────────────────────────────────

interface ModelMetrics {
  accuracy?: number;
  macro_f1?: number;
  [key: string]: unknown;
}

interface ModelItem {
  id: string;
  model_name: string;
  version: string;
  status: string;
  trained_on?: string;
  n_rows?: number;
  metrics?: ModelMetrics;
  promoted_by?: string;
  [key: string]: unknown;
}

interface TrainingRunItem {
  id: string;
  model_name: string;
  status: string;
  progress_pct?: number;
  logs?: string[];
  started_at?: string;
  finished_at?: string;
  [key: string]: unknown;
}

interface ScraperScheduleItem {
  source: string;
  cron: string;
  enabled: boolean;
  min_interval_guard?: number;
}

interface ScrapeRunItem {
  id: string;
  source: string;
  status: string;
  started_at?: string;
  finished_at?: string;
  postings_new?: number;
  postings_dupe?: number;
  blocked?: boolean;
  errors?: string[];
}

interface ComponentHealth {
  status: string;
  error?: string;
  [key: string]: unknown;
}

interface SystemHealthData {
  overall?: string;
  components?: Record<string, ComponentHealth>;
}

interface AuditLogItem {
  id: string;
  created_at?: string;
  role?: string;
  action: string;
  resource_type: string;
  resource_id?: string;
  actor_id?: string;
}

function formatLocalTime(iso?: string | null, fallback = '-'): string {
  if (!iso) return fallback;
  const trimmed = iso.trim();
  // MongoDB stores UTC; append 'Z' if timezone offset is missing so browser converts to local time (PKT +5:00)
  const hasTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed);
  const parsed = new Date(hasTz ? trimmed : `${trimmed}Z`);
  return Number.isNaN(parsed.getTime()) ? trimmed : parsed.toLocaleString();
}

function getErrorMessage(err: unknown, defaultMsg: string): string {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const res = (err as { response?: { data?: { error?: { message?: string } } } }).response;
    if (res?.data?.error?.message) {
      return res.data.error.message;
    }
  }
  return defaultMsg;
}

// ── Shared helpers ────────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ marginBottom: '2rem' }}>
      <h2 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '1rem', color: '#ffffff', letterSpacing: '-0.01em' }}>{title}</h2>
      {children}
    </section>
  );
}

function Card({ children }: { children: ReactNode }) {
  return (
    <div style={{
      background: 'rgba(255,255,255,0.05)',
      border: '1px solid rgba(124,58,237,0.2)',
      borderRadius: '12px',
      padding: '1.5rem',
      marginBottom: '1rem',
    }}>
      {children}
    </div>
  );
}

function Badge({ value, color = '#7c3aed' }: { value: string; color?: string }) {
  return (
    <span style={{
      background: color,
      color: '#fff',
      borderRadius: '6px',
      padding: '2px 8px',
      fontSize: '0.75rem',
      fontWeight: 600,
    }}>{value}</span>
  );
}

function statusColor(status: string) {
  const map: Record<string, string> = {
    ok: '#22c55e', error: '#ef4444', degraded: '#f59e0b', completed: '#22c55e',
    failed: '#ef4444', running: '#3b82f6', queued: '#f59e0b', skipped: '#6b7280',
    active: '#22c55e', rejected: '#ef4444', archived: '#6b7280',
  };
  return map[status] ?? '#7c3aed';
}

export function SuperAdminNav({ current }: { current: 'models' | 'scraper' | 'system' | 'admins' }) {
  const clearSession = useAuthStore((state) => state.clearSession);
  const navigate = useNavigate();

  const signOut = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    }
    clearSession();
    navigate('/login');
  };

  const navLinkStyle = (active: boolean) => ({
    padding: '0.5rem 1rem',
    borderRadius: '8px',
    color: '#ffffff',
    background: active ? '#7c3aed' : 'transparent',
    textDecoration: 'none',
    fontWeight: 600,
    fontSize: '0.875rem',
    transition: 'all 0.15s ease',
  });

  return (
    <header style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingBottom: '1.5rem',
      borderBottom: '1px solid rgba(124,58,237,0.2)',
      marginBottom: '2rem',
      flexWrap: 'wrap',
      gap: '1rem',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <img src="/logo-icon.png" alt="NexCareer" style={{ height: '36px', width: 'auto', objectFit: 'contain' }} />
        <div>
          <div style={{ fontWeight: 800, fontSize: '1.15rem', letterSpacing: '-0.02em', display: 'flex', alignItems: 'center' }}>
            <span style={{ color: '#22c55e' }}>Nex</span><span style={{ color: '#ffffff' }}>Career</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: '#e2e8f0' }}>Super Admin Control Plane</div>
        </div>
      </div>
      <nav style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        <Link to="/super/models" style={navLinkStyle(current === 'models')}>AI Models</Link>
        <Link to="/super/scraper" style={navLinkStyle(current === 'scraper')}>Job Scraper</Link>
        <Link to="/super/system" style={navLinkStyle(current === 'system')}>System Health</Link>
        <Link to="/super/admins" style={navLinkStyle(current === 'admins')}>University Admins</Link>
        <button
          onClick={signOut}
          title="Sign out"
          style={{
            background: 'rgba(239,68,68,0.15)',
            border: '1px solid rgba(239,68,68,0.3)',
            color: '#f87171',
            borderRadius: '8px',
            padding: '0.5rem 1rem',
            cursor: 'pointer',
            fontSize: '0.875rem',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            marginLeft: '0.5rem',
          }}
        >
          <LogOut size={16} /> Sign out
        </button>
      </nav>
    </header>
  );
}

// ── Super Admin: Models & Training ────────────────────────────────────────────

export function SuperAdminModelsPage() {
  const [models, setModels] = useState<ModelItem[]>([]);
  const [runs, setRuns] = useState<TrainingRunItem[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>('career_xgb');
  const [trainingLog, setTrainingLog] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expandedModels, setExpandedModels] = useState<Record<string, boolean>>({});

  const fetchData = () => {
    api.get<{ items: ModelItem[] }>('/superadmin/models').then(r => setModels(r.data.items)).catch(() => {});
    api.get<{ items: TrainingRunItem[] }>('/superadmin/training-runs?page_size=10').then(r => setRuns(r.data.items)).catch(() => {});
  };

  useEffect(() => { fetchData(); }, []);

  const triggerRetrain = async (modelName: string) => {
    setLoading(true);
    setError('');
    try {
      const r = await api.post<{ training_run_id: string }>(`/superadmin/models/${modelName}/retrain`);
      const runId = r.data.training_run_id;
      setTrainingLog(`Training run started: ${runId} (${modelName})\n[5%] queued - Waiting for AI Engine...\n`);

      // Poll authenticated endpoint (EventSource cannot send Bearer Authorization header)
      const poll = async (attempt: number) => {
        try {
          const res = await api.get<TrainingRunItem>(`/superadmin/training-runs/${runId}`);
          const data = res.data;
          const logs = data.logs || [];
          const logLines = logs.map((line) => `  • ${line}`).join('\n');
          setTrainingLog(
            `Training run: ${runId} (${modelName})\n[${data.progress_pct ?? 0}%] ${data.status}${logLines ? `\n${logLines}` : ''}\n`
          );
          if (data.status === 'completed') {
            toast.success(`${modelName} retraining completed!`);
            fetchData();
            setLoading(false);
            return;
          }
          if (data.status === 'failed' || data.status === 'rejected') {
            toast.error(`${modelName} retraining ${data.status}.`);
            fetchData();
            setLoading(false);
            return;
          }
        } catch {
          // transient poll failure; retry
        }
        if (attempt < 60) {
          window.setTimeout(() => void poll(attempt + 1), 1500);
        } else {
          setLoading(false);
          fetchData();
        }
      };
      window.setTimeout(() => void poll(1), 1000);
    } catch (e: unknown) {
      setError(getErrorMessage(e, 'Failed to trigger retraining'));
      setLoading(false);
    }
  };

  const rollback = async (modelName: string, version: string) => {
    try {
      await api.post(`/superadmin/models/${modelName}/rollback/${version}`);
      toast.success(`Rolled back ${modelName} to ${version}`);
      fetchData();
    } catch (e: unknown) {
      setError(getErrorMessage(e, 'Rollback failed'));
    }
  };

  // Group models by name
  const byName = models.reduce((acc: Record<string, ModelItem[]>, m) => {
    const key = m.model_name;
    (acc[key] = acc[key] || []).push(m);
    return acc;
  }, {});

  return (
    <main style={{ minHeight: '100vh', background: '#0f0a1a', color: '#ffffff', padding: '2rem', fontFamily: 'Inter, sans-serif' }}>
      <SuperAdminNav current="models" />
      <h1 style={{ fontSize: '2rem', fontWeight: 700, marginBottom: '0.5rem', color: '#ffffff' }}>
        AI Model Management
      </h1>
      <p style={{ color: '#e2e8f0', fontSize: '0.95rem', marginBottom: '1.5rem' }}>
        Configure, evaluate, calibrate, and trigger automated retraining loops for the XGBoost career prediction engine and semantic NLP layers.
      </p>
      {error && <div style={{ color: '#ef4444', marginBottom: '1rem', padding: '0.75rem', background: 'rgba(239,68,68,0.1)', borderRadius: '8px' }}>{error}</div>}

      {/* Model Retraining Console (Matching Legacy Server-Node / SuperAdminDashboard) */}
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'linear-gradient(135deg, #6366f1, #3b82f6)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Brain size={18} color="#fff" />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#fff', fontWeight: 600 }}>Model Retraining &amp; Integrity Console</h3>
              <span style={{ fontSize: '0.8rem', color: '#e2e8f0' }}>XGBoost calibrated multiclass model &amp; BERT skill matching pipeline</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              aria-label="Target model"
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              style={{ padding: '0.55rem 0.85rem', borderRadius: '8px', background: '#0f172a', border: '1px solid #334155', color: '#fff', fontSize: '0.875rem' }}
            >
              <option value="career_xgb">career_xgb (XGBoost Career Engine)</option>
              <option value="skill_bert">skill_bert (BERT Skill Extraction)</option>
              <option value="interest_nlp">interest_nlp (Interest NLP Mapping)</option>
            </select>
            <button
              id="btn-model-retrain"
              onClick={() => void triggerRetrain(selectedModel)}
              disabled={loading}
              style={{
                background: 'linear-gradient(135deg, #7c3aed, #6366f1)',
                color: '#fff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.55rem 1.25rem',
                cursor: loading ? 'not-allowed' : 'pointer',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 12px rgba(124,58,237,0.3)',
              }}
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
              {loading ? 'Retraining in Progress...' : 'Trigger Retraining Cycle'}
            </button>
          </div>
        </div>

        {trainingLog && (
          <div style={{ marginTop: '1rem', background: '#020617', border: '1px solid #1e293b', borderRadius: '8px', padding: '0.75rem 1rem' }}>
            <div style={{ fontSize: '0.75rem', color: '#38bdf8', fontWeight: 600, marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Terminal size={14} /> Training Telemetry Stream
            </div>
            <pre style={{ margin: 0, fontSize: '0.8rem', color: '#a78bfa', fontFamily: 'monospace', whiteSpace: 'pre-wrap' }}>
              {trainingLog}
            </pre>
          </div>
        )}
      </Card>

      {Object.entries(byName).length === 0 && !loading && (
        <Card><p style={{ color: '#e2e8f0' }}>No model versions in database. Click "Trigger Retraining Cycle" above to train.</p></Card>
      )}

      {Object.entries(byName).map(([name, versions]) => {
        const sortedVersions = [...versions].sort((a, b) => {
          if (a.status === 'active' && b.status !== 'active') return -1;
          if (b.status === 'active' && a.status !== 'active') return 1;
          return (b.version || '').localeCompare(a.version || '');
        });
        const isExpanded = !!expandedModels[name];
        const visibleVersions = isExpanded ? sortedVersions : sortedVersions.slice(0, 5);
        return (
        <Section key={name} title={`${name} (${versions.length} versions)`}>
          <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              id={`retrain-${name}`}
              onClick={() => triggerRetrain(name)}
              disabled={loading}
              style={{ background: '#7c3aed', color: '#fff', border: 'none', borderRadius: '8px', padding: '0.5rem 1.25rem', cursor: 'pointer', fontWeight: 600 }}
            >
              {loading ? '...' : 'Retrain Now'}
            </button>
            {sortedVersions.length > 5 && (
              <button
                type="button"
                onClick={() => setExpandedModels((prev) => ({ ...prev, [name]: !prev[name] }))}
                style={{ background: 'transparent', color: '#e2e8f0', border: '1px solid rgba(124,58,237,0.45)', borderRadius: '8px', padding: '0.45rem 0.9rem', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}
              >
                {isExpanded ? 'Show latest 5 only' : `Show all ${sortedVersions.length} versions`}
              </button>
            )}
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem', color: '#ffffff' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(124,58,237,0.35)' }}>
                  {['Version', 'Status', 'Trained On', 'Rows', 'Accuracy', 'macro_F1', 'Promoted By'].map(h => (
                    <th key={h} style={{ textAlign: 'left', padding: '0.65rem 0.5rem', color: '#e2e8f0', fontWeight: 600 }}>{h}</th>
                  ))}
                  <th style={{ textAlign: 'left', color: '#e2e8f0', fontWeight: 600, padding: '0.65rem 0.5rem' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleVersions.map((v) => (
                  <tr key={v.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                    <td style={{ padding: '0.65rem 0.5rem', color: '#ffffff', borderTop: '1px solid rgba(255,255,255,0.08)', fontWeight: 500 }}>{v.version}</td>
                    <td style={{ padding: '0.65rem 0.5rem', color: '#ffffff', borderTop: '1px solid rgba(255,255,255,0.08)' }}><Badge value={v.status} color={statusColor(v.status)} /></td>
                    <td style={{ padding: '0.65rem 0.5rem', color: '#ffffff', borderTop: '1px solid rgba(255,255,255,0.08)' }}>{v.trained_on}</td>
                    <td style={{ padding: '0.65rem 0.5rem', color: '#ffffff', borderTop: '1px solid rgba(255,255,255,0.08)' }}>{v.n_rows}</td>
                    <td style={{ padding: '0.65rem 0.5rem', color: '#ffffff', borderTop: '1px solid rgba(255,255,255,0.08)' }}>{v.metrics?.accuracy?.toFixed(3) ?? '-'}</td>
                    <td style={{ padding: '0.65rem 0.5rem', color: '#ffffff', borderTop: '1px solid rgba(255,255,255,0.08)' }}>{v.metrics?.macro_f1?.toFixed(3) ?? '-'}</td>
                    <td style={{ padding: '0.65rem 0.5rem', color: '#ffffff', borderTop: '1px solid rgba(255,255,255,0.08)' }}>{v.promoted_by ?? '-'}</td>
                    <td style={{ padding: '0.65rem 0.5rem', color: '#ffffff', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                      {v.status !== 'active' && (
                        <button
                          id={`rollback-${v.id}`}
                          onClick={() => rollback(name, v.version)}
                          style={{ background: 'transparent', color: '#ffffff', border: '1px solid #7c3aed', borderRadius: '6px', padding: '2px 10px', cursor: 'pointer', fontSize: '0.75rem' }}
                        >
                          Rollback
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
        );
      })}

      {trainingLog && (
        <Section title="Training Log">
          <pre style={{ background: '#1e1b2e', padding: '1rem', borderRadius: '8px', color: '#a5f3fc', fontSize: '0.8rem', overflowX: 'auto', whiteSpace: 'pre-wrap' }}>
            {trainingLog}
          </pre>
        </Section>
      )}

      <Section title="Recent Training Runs">
        {runs.map((run) => (
          <Card key={run.id}>
            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <Badge value={run.status} color={statusColor(run.status)} />
              <span style={{ fontWeight: 600, color: '#ffffff' }}>{run.model_name}</span>
              <span style={{ color: '#e2e8f0', fontSize: '0.875rem' }}>
                {formatLocalTime(run.started_at)}
              </span>
              <span style={{ color: '#e2e8f0', fontSize: '0.875rem' }}>{run.progress_pct}%</span>
            </div>
          </Card>
        ))}
        {runs.length === 0 && <p style={{ color: '#e2e8f0' }}>No training runs yet.</p>}
      </Section>
    </main>
  );
}

// ── Super Admin: Scraper Governance ──────────────────────────────────────────

export function SuperAdminScraperPage() {
  const [schedules, setSchedules] = useState<ScraperScheduleItem[]>([]);
  const [runs, setRuns] = useState<ScrapeRunItem[]>([]);
  const [scrapedData, setScrapedData] = useState<{ id: string; kind: string; source: string; title: string; subtitle: string; skills: string[]; url: string; updated_at?: string }[]>([]);
  const [scrapedCounts, setScrapedCounts] = useState<{ jobs: number; courses: number }>({ jobs: 0, courses: 0 });
  const [dataSourceFilter, setDataSourceFilter] = useState('');
  const [selectedSource, setSelectedSource] = useState('rozee');
  const [selectedCron, setSelectedCron] = useState('0 */6 * * *');
  const [harvesting, setHarvesting] = useState(false);
  const [error, setError] = useState('');

  const fetch = (filterSource: string = dataSourceFilter) => {
    api.get<{ items: ScraperScheduleItem[] }>('/superadmin/scraper/schedules').then(r => setSchedules(r.data.items)).catch(() => {});
    api.get<{ items: ScrapeRunItem[] }>('/superadmin/scraper/runs?page_size=20').then(r => setRuns(r.data.items)).catch(() => {});
    api.get<{ items: typeof scrapedData; counts: { jobs: number; courses: number } }>('/superadmin/scraper/data', {
      params: { ...(filterSource ? { source: filterSource } : {}), limit: 30 },
    }).then(r => {
      setScrapedData(r.data.items ?? []);
      if (r.data.counts) setScrapedCounts(r.data.counts);
    }).catch(() => {});
  };

  useEffect(() => { fetch(dataSourceFilter); }, [dataSourceFilter]);

  useEffect(() => {
    const hasActive = runs.some((r) => r.status === 'running' || r.status === 'queued');
    if (!hasActive) return undefined;
    const timer = window.setInterval(() => fetch(dataSourceFilter), 2500);
    return () => window.clearInterval(timer);
  }, [runs, dataSourceFilter]);

  const runNow = async (source: string) => {
    setHarvesting(true);
    try {
      await api.post('/superadmin/scraper/run', { source });
      toast.success(`Harvest triggered for ${source}`);
      fetch(dataSourceFilter);
      window.setTimeout(() => fetch(dataSourceFilter), 3000);
    } catch (e: unknown) {
      setError(getErrorMessage(e, 'Failed to trigger run'));
    } finally {
      setHarvesting(false);
    }
  };

  const updateScheduleCron = async () => {
    try {
      await api.put(`/superadmin/scraper/schedules/${selectedSource}`, { cron: selectedCron, enabled: true });
      toast.success(`Schedule updated for ${selectedSource}`);
      fetch();
    } catch (e: unknown) {
      setError(getErrorMessage(e, 'Failed to update schedule'));
    }
  };

  const toggle = async (source: string, enabled: boolean) => {
    await api.post(`/superadmin/scraper/sources/${source}/toggle`, { enabled }).catch(() => {});
    fetch();
  };

  return (
    <main style={{ minHeight: '100vh', background: '#0f0a1a', color: '#ffffff', padding: '2rem', fontFamily: 'Inter, sans-serif' }}>
      <SuperAdminNav current="scraper" />
      <h1 style={{ fontSize: '2rem', fontWeight: 700, marginBottom: '0.5rem', color: '#ffffff' }}>
        Scraper Governance
      </h1>
      <p style={{ color: '#e2e8f0', fontSize: '0.95rem', marginBottom: '1.5rem' }}>
        Control automated data harvesting jobs, bypass schedules with manual overrides, and review scrape history.
      </p>
      {error && <div style={{ color: '#ef4444', marginBottom: '1rem', padding: '0.75rem', background: 'rgba(239,68,68,0.1)', borderRadius: '8px' }}>{error}</div>}

      {/* Scraper Execution Console (Matching Legacy Server-Node / SuperAdminDashboard) */}
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'linear-gradient(135deg, #a855f7, #6366f1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Activity size={18} color="#fff" />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#fff', fontWeight: 600 }}>Scraper Execution Console</h3>
              <span style={{ fontSize: '0.8rem', color: '#e2e8f0' }}>Zero-block public JSON ATS/API feeds &amp; Selenium automation for Pakistani &amp; remote tech jobs</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              aria-label="Scraper target"
              value={selectedSource}
              onChange={(e) => setSelectedSource(e.target.value)}
              style={{ padding: '0.55rem 0.85rem', borderRadius: '8px', background: '#0f172a', border: '1px solid #334155', color: '#fff', fontSize: '0.875rem' }}
            >
              <option value="rozee">Rozee.pk (Primary Job Portal)</option>
              <option value="pakistan_ats">Pakistan ATS Boards (Motive, Careem — Zero-Block)</option>
              <option value="remotive">Remotive (Live Remote Tech API)</option>
              <option value="arbeitnow">Arbeitnow (Live Tech Job Board API)</option>
              <option value="aggregator">Aggregator API (JSearch / SerpApi — Pakistan)</option>
              <option value="linkedin">LinkedIn Jobs (Enterprise)</option>
              <option value="coursera">Coursera (Online Courses)</option>
              <option value="udemy">Udemy (Online Courses)</option>
            </select>
            <button
              onClick={() => void runNow(selectedSource)}
              disabled={harvesting}
              style={{
                background: 'linear-gradient(135deg, #a855f7, #6366f1)',
                color: '#fff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.55rem 1.25rem',
                cursor: harvesting ? 'not-allowed' : 'pointer',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 12px rgba(168,85,247,0.3)',
              }}
            >
              <Play size={15} /> {harvesting ? 'Harvesting in Progress...' : 'Execute Manual Harvest Override'}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap', borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '1rem' }}>
          <span style={{ fontSize: '0.85rem', color: '#ffffff', fontWeight: 500 }}>Update Harvest Frequency:</span>
          <select
            value={selectedCron}
            onChange={(e) => setSelectedCron(e.target.value)}
            style={{ padding: '0.45rem 0.75rem', borderRadius: '8px', background: '#0f172a', border: '1px solid #334155', color: '#fff', fontSize: '0.8rem' }}
          >
            <option value="0 */1 * * *">Every Hour</option>
            <option value="0 */6 * * *">Every 6 Hours</option>
            <option value="0 */12 * * *">Every 12 Hours</option>
            <option value="0 0 * * *">Daily at Midnight</option>
            <option value="0 2 * * 1">Weekly (Mondays 2 AM)</option>
            <option value="0 2 1,15 * *">Twice a Month (1st &amp; 15th)</option>
            <option value="0 2 1 * *">Monthly (1st of Month)</option>
            <option value="0 2 1 */3 *">Every 3 Months (Quarterly)</option>
            <option value="0 2 1 */6 *">Every 6 Months (Per Semester)</option>
          </select>
          <button
            onClick={() => void updateScheduleCron()}
            style={{ background: 'transparent', border: '1px solid rgba(168,85,247,0.6)', color: '#ffffff', borderRadius: '8px', padding: '0.45rem 0.85rem', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}
          >
            Save Frequency
          </button>
        </div>
      </Card>

      <Section title="Active Scraper Schedules">
        {schedules.length === 0 && <p style={{ color: '#e2e8f0' }}>Loading schedules...</p>}
        {schedules.map((s) => (
          <Card key={s.source}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <strong style={{ fontSize: '1rem', color: '#ffffff' }}>{s.source}</strong>
                <Badge value={s.enabled ? 'enabled' : 'disabled'} color={s.enabled ? '#22c55e' : '#6b7280'} />
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  id={`toggle-${s.source}`}
                  onClick={() => toggle(s.source, !s.enabled)}
                  style={{ background: 'transparent', border: '1px solid rgba(124,58,237,0.55)', color: '#ffffff', borderRadius: '8px', padding: '0.4rem 0.75rem', cursor: 'pointer' }}
                >
                  {s.enabled ? 'Disable' : 'Enable'}
                </button>
                <button
                  id={`run-${s.source}`}
                  onClick={() => runNow(s.source)}
                  style={{ background: '#7c3aed', color: '#fff', border: 'none', borderRadius: '8px', padding: '0.4rem 0.75rem', cursor: 'pointer', fontWeight: 600 }}
                >
                  Run Now
                </button>
              </div>
            </div>
          </Card>
        ))}
      </Section>

      <Section title={`Latest Scraped Data (${scrapedCounts.jobs} Jobs · ${scrapedCounts.courses} Courses)`}>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
          {[
            { key: '', label: 'All Updated' },
            { key: 'pakistan_ats', label: 'Pakistan ATS' },
            { key: 'remotive', label: 'Remotive' },
            { key: 'arbeitnow', label: 'Arbeitnow' },
            { key: 'rozee', label: 'Rozee Jobs' },
            { key: 'linkedin', label: 'LinkedIn Jobs' },
            { key: 'coursera', label: 'Coursera Courses' },
            { key: 'udemy', label: 'Udemy Courses' },
          ].map((tab) => (
            <button
              key={tab.key || 'all'}
              type="button"
              onClick={() => setDataSourceFilter(tab.key)}
              style={{
                background: dataSourceFilter === tab.key ? '#7c3aed' : 'rgba(124,58,237,0.12)',
                color: '#fff',
                border: '1px solid rgba(124,58,237,0.35)',
                borderRadius: '8px',
                padding: '0.35rem 0.75rem',
                cursor: 'pointer',
                fontSize: '0.8rem',
                fontWeight: 600,
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
        {scrapedData.length === 0 && <p style={{ color: '#e2e8f0' }}>No scraped records yet. Click Run Now above to harvest live data.</p>}
        {scrapedData.map((item) => (
          <Card key={`${item.kind}-${item.id}`}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div>
                <Badge value={item.source} color={item.kind === 'course' ? '#06b6d4' : '#7c3aed'} />
                <strong style={{ marginLeft: '0.5rem', fontSize: '0.95rem', color: '#ffffff' }}>{item.title}</strong>
                <div style={{ color: '#e2e8f0', fontSize: '0.8rem', marginTop: '0.2rem' }}>
                  {item.subtitle}
                  {item.skills.length > 0 && ` · Skills: ${item.skills.slice(0, 5).join(', ')}`}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                {item.updated_at && (
                  <span style={{ color: '#e2e8f0', fontSize: '0.78rem' }}>
                    Updated {formatLocalTime(item.updated_at, '')}
                  </span>
                )}
                {item.url && (
                  <a href={item.url} target="_blank" rel="noreferrer" style={{ color: '#38bdf8', fontSize: '0.8rem', textDecoration: 'none' }}>
                    Open ↗
                  </a>
                )}
              </div>
            </div>
          </Card>
        ))}
      </Section>

      <Section title="Run History (Updated Runs)">
        {runs.filter((r) => r.status !== 'skipped').length === 0 && <p style={{ color: '#e2e8f0' }}>No completed scrape runs yet.</p>}
        {runs.filter((r) => r.status !== 'skipped').map((run) => (
          <Card key={run.id}>
            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <Badge value={run.status} color={statusColor(run.status)} />
              <strong style={{ color: '#ffffff' }}>{run.source}</strong>
              <span style={{ color: '#e2e8f0', fontSize: '0.875rem' }}>{formatLocalTime(run.started_at, '')}</span>
              <span style={{ color: '#22c55e', fontSize: '0.875rem' }}>+{run.postings_new ?? 0} new</span>
              <span style={{ color: '#f59e0b', fontSize: '0.875rem' }}>{run.postings_dupe ?? 0} dup</span>
              {run.blocked && <Badge value="BLOCKED" color="#ef4444" />}
            </div>
          </Card>
        ))}
      </Section>
    </main>
  );
}

// ── Super Admin: System Health & Audit ───────────────────────────────────────

export function SuperAdminSystemPage() {
  const [health, setHealth] = useState<SystemHealthData | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [flagsDirty, setFlagsDirty] = useState(false);
  const [error, setError] = useState('');

  // Live Incident Center & System Broadcast state
  const [broadcastTarget, setBroadcastTarget] = useState<'all' | 'student' | 'counselor' | 'admin'>('all');
  const [broadcastPriority, setBroadcastPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [broadcastTitle, setBroadcastTitle] = useState('Global System Announcement');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcasting, setBroadcasting] = useState(false);

  useEffect(() => {
    api.get<SystemHealthData>('/superadmin/system/health').then(r => setHealth(r.data)).catch(() => {});
    api.get<{ items: AuditLogItem[] }>('/superadmin/audit-logs?page_size=20').then(r => setAuditLogs(r.data.items)).catch(() => {});
    api.get<{ flags?: Record<string, boolean> }>('/superadmin/settings').then(r => setFlags(r.data.flags || {})).catch(() => {});
  }, []);

  const saveFlags = async () => {
    try {
      await api.put('/superadmin/settings', flags);
      setFlagsDirty(false);
    } catch (e: unknown) {
      setError(getErrorMessage(e, 'Failed to save flags'));
    }
  };

  const handleBroadcast = async (e: FormEvent) => {
    e.preventDefault();
    if (!broadcastMessage.trim()) return;
    setBroadcasting(true);
    try {
      const res = await api.post<{ message: string; recipients_count: number }>('/superadmin/broadcast', {
        target_role: broadcastTarget,
        priority: broadcastPriority,
        title: broadcastTitle.trim() || 'Global System Announcement',
        message: broadcastMessage.trim(),
      });
      toast.success(res.data.message || 'System broadcast dispatched successfully!');
      setBroadcastMessage('');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to dispatch broadcast.'));
    } finally {
      setBroadcasting(false);
    }
  };

  return (
    <main style={{ minHeight: '100vh', background: '#0f0a1a', color: '#ffffff', padding: '2rem', fontFamily: 'Inter, sans-serif' }}>
      <SuperAdminNav current="system" />
      <h1 style={{ fontSize: '2rem', fontWeight: 700, marginBottom: '0.5rem', color: '#ffffff' }}>
        System &amp; Audit
      </h1>
      {error && <div style={{ color: '#ef4444', marginBottom: '1rem', padding: '0.75rem', background: 'rgba(239,68,68,0.1)', borderRadius: '8px' }}>{error}</div>}

      {/* Live Incident Center & Global System Broadcast Console */}
      <Section title="Live Incident Center &amp; System Broadcast">
        <Card>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '1rem' }}>
            <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'linear-gradient(135deg, #ef4444, #f59e0b)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Bell size={18} color="#fff" />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#fff', fontWeight: 600 }}>Emergency Broadcast &amp; Alert Dispatcher</h3>
              <span style={{ fontSize: '0.8rem', color: '#e2e8f0' }}>
                Broadcast high-priority system announcements globally or role-targeted across active user sessions.
              </span>
            </div>
          </div>

          <form onSubmit={handleBroadcast} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: '#e2e8f0', marginBottom: '0.35rem' }}>Target Audience</label>
                <select
                  aria-label="Broadcast Target Audience"
                  value={broadcastTarget}
                  onChange={(e) => setBroadcastTarget(e.target.value as 'all' | 'student' | 'counselor' | 'admin')}
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '8px', background: '#0f172a', border: '1px solid #334155', color: '#fff', fontSize: '0.875rem' }}
                >
                  <option value="all">Global (All Registered Users)</option>
                  <option value="student">Students Only</option>
                  <option value="counselor">Career Counselors Only</option>
                  <option value="admin">University Administrators Only</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: '#e2e8f0', marginBottom: '0.35rem' }}>Priority Level</label>
                <select
                  aria-label="Broadcast Priority Level"
                  value={broadcastPriority}
                  onChange={(e) => setBroadcastPriority(e.target.value as 'low' | 'medium' | 'high' | 'urgent')}
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '8px', background: '#0f172a', border: '1px solid #334155', color: '#fff', fontSize: '0.875rem' }}
                >
                  <option value="low">Low (General Notice)</option>
                  <option value="medium">Medium (Standard Announcement)</option>
                  <option value="high">High (Important Action Required)</option>
                  <option value="urgent">Urgent (Immediate System Alert)</option>
                </select>
              </div>

              <div style={{ gridColumn: 'span 2' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', color: '#e2e8f0', marginBottom: '0.35rem' }}>Announcement Title</label>
                <input
                  type="text"
                  placeholder="e.g. Course Registration Deadline Extended / System Maintenance Window"
                  value={broadcastTitle}
                  onChange={(e) => setBroadcastTitle(e.target.value)}
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '8px', background: '#0f172a', border: '1px solid #334155', color: '#fff', fontSize: '0.875rem', boxSizing: 'border-box' }}
                  required
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', color: '#e2e8f0', marginBottom: '0.35rem' }}>Announcement Body</label>
              <textarea
                rows={3}
                placeholder="Enter announcement text to display in notification banners and push to all active sessions..."
                value={broadcastMessage}
                onChange={(e) => setBroadcastMessage(e.target.value)}
                style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '8px', background: '#0f172a', border: '1px solid #334155', color: '#fff', fontSize: '0.875rem', boxSizing: 'border-box', resize: 'vertical' }}
                required
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="submit"
                disabled={broadcasting || !broadcastMessage.trim()}
                style={{
                  background: 'linear-gradient(135deg, #ef4444, #f59e0b)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '0.55rem 1.25rem',
                  cursor: broadcasting || !broadcastMessage.trim() ? 'not-allowed' : 'pointer',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  boxShadow: '0 4px 12px rgba(239,68,68,0.3)',
                }}
              >
                <Send size={15} /> {broadcasting ? 'Dispatching Broadcast...' : 'Dispatch System Broadcast'}
              </button>
            </div>
          </form>
        </Card>
      </Section>

      <Section title="System Health">
        {!health && <p style={{ color: '#94a3b8' }}>Loading...</p>}
        {health && health.components && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem' }}>
            {Object.entries(health.components).map(([comp, info]: [string, ComponentHealth]) => (
              <Card key={comp}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ textTransform: 'capitalize' }}>{comp.replace('_', ' ')}</strong>
                  <Badge value={info.status} color={statusColor(info.status)} />
                </div>
                {info.error && <p style={{ color: '#f87171', fontSize: '0.75rem', marginTop: '0.5rem' }}>{info.error}</p>}
              </Card>
            ))}
          </div>
        )}
      </Section>

      <Section title="Feature Flags">
        <Card>
          {Object.entries(flags).map(([key, val]) => (
            <div key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <label htmlFor={`flag-${key}`} style={{ fontFamily: 'monospace', fontSize: '0.875rem' }}>{key}</label>
              <input
                id={`flag-${key}`}
                type="checkbox"
                checked={!!val}
                onChange={(e) => { setFlags(f => ({ ...f, [key]: e.target.checked })); setFlagsDirty(true); }}
              />
            </div>
          ))}
          {Object.keys(flags).length === 0 && <p style={{ color: '#94a3b8' }}>No flags configured.</p>}
          {flagsDirty && (
            <button onClick={saveFlags} id="save-flags" style={{ background: '#7c3aed', color: '#fff', border: 'none', borderRadius: '8px', padding: '0.5rem 1.25rem', cursor: 'pointer', fontWeight: 600, marginTop: '0.5rem' }}>
              Save Flags
            </button>
          )}
        </Card>
      </Section>

      <Section title="Audit Log (last 20)">
        {auditLogs.length === 0 && <p style={{ color: '#e2e8f0' }}>No audit records found.</p>}
        {auditLogs.map((log) => (
          <Card key={log.id}>
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap', fontSize: '0.875rem' }}>
              <span style={{ color: '#e2e8f0' }}>{formatLocalTime(log.created_at, '')}</span>
              <Badge value={log.role || 'system'} color="#7c3aed" />
              <strong style={{ color: '#ffffff' }}>{log.action}</strong>
              <span style={{ color: '#e2e8f0' }}>{log.resource_type}:{log.resource_id}</span>
            </div>
          </Card>
        ))}
      </Section>

      <footer style={{ marginTop: '3rem', textAlign: 'center', color: '#cbd5e1', fontSize: '0.75rem' }}>
        NexCareer provides guidance; it does not guarantee job placement or replace human counselors.
      </footer>
    </main>
  );
}

// ── University Admin Governance & Head Admin Provisioning ─────────────────────

interface AdminUserItem {
  id: string;
  full_name: string;
  email: string;
  role: string;
  department?: string;
  is_head_admin?: boolean;
  is_active?: boolean;
  locked_until?: string | null;
  created_at?: string | null;
  last_login_at?: string | null;
}

export function SuperAdminAdminsPage() {
  const user = useAuthStore((state) => state.user);
  const [admins, setAdmins] = useState<AdminUserItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Head Admin creation form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('Computer Science');
  const [password, setPassword] = useState('');
  const [provisioning, setProvisioning] = useState(false);
  const [provisionResult, setProvisionResult] = useState<{
    success: boolean;
    message: string;
    email?: string;
    temp_password?: string;
  } | null>(null);

  const loadAdmins = async () => {
    setLoading(true);
    try {
      const res = await api.get<{ items: AdminUserItem[]; total: number }>('/superadmin/admins');
      setAdmins(res.data.items);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load university administrators.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAdmins();
  }, []);

  const handleProvision = async (e: FormEvent) => {
    e.preventDefault();
    setProvisioning(true);
    setProvisionResult(null);
    try {
      const res = await api.post<{
        message: string;
        user: { id: string; email: string; temp_password?: string; full_name: string };
      }>('/superadmin/head-admin/create', {
        name,
        email,
        department,
        password: password.trim() || undefined,
      });

      setProvisionResult({
        success: true,
        message: res.data.message || 'Head Admin provisioned successfully!',
        email: res.data.user.email,
        temp_password: res.data.user.temp_password,
      });
      setName('');
      setEmail('');
      setPassword('');
      toast.success('Head Admin provisioned successfully!');
      await loadAdmins();
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to provision Head Admin.');
      setProvisionResult({ success: false, message: msg });
      toast.error(msg);
    } finally {
      setProvisioning(false);
    }
  };

  const toggleActive = async (admin: AdminUserItem) => {
    try {
      await api.put(`/superadmin/admins/${admin.id}/status`, {
        is_active: !admin.is_active,
      });
      toast.success(`Admin account ${admin.is_active ? 'deactivated' : 'activated'}.`);
      await loadAdmins();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update admin account status.'));
    }
  };

  const unlockAccount = async (admin: AdminUserItem) => {
    try {
      await api.put(`/superadmin/admins/${admin.id}/status`, {
        unlock: true,
      });
      toast.success('Admin account unlocked.');
      await loadAdmins();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to unlock admin account.'));
    }
  };

  const copyToClipboard = (text: string) => {
    void navigator.clipboard.writeText(text);
    toast.success('Password copied to clipboard!');
  };

  if (!user || user.role !== 'super_admin') {
    return (
      <main style={{ padding: '2rem', color: '#f87171' }}>
        Access denied. Super administrator privileges required.
      </main>
    );
  }

  return (
    <main style={{ padding: '2rem', maxWidth: '1200px', margin: '0 auto', color: '#e2e8f0', minHeight: '100vh', background: '#0b0f19' }}>
      <SuperAdminNav current="admins" />

      <div style={{ marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 700, color: '#fff', marginBottom: '0.5rem' }}>
          University Administration &amp; Head Admin Provisioning
        </h1>
        <p style={{ color: '#e2e8f0', fontSize: '0.95rem' }}>
          Provision new campus Head University Administrators with elevated academic authorities. Dedicated role-isolated portal: University Admins access their own curriculum, catalog, and student admissions workspaces.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '2rem', marginBottom: '2rem' }}>
        {/* Head Admin Provisioning Widget */}
        <Card>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '1.25rem' }}>
            <div style={{
              width: '40px', height: '40px', borderRadius: '10px',
              background: 'linear-gradient(135deg, #a855f7, #6366f1)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
            }}>
              <UserPlus size={20} color="#fff" />
            </div>
            <div>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 600, color: '#fff', margin: 0 }}>Provision Head Admin</h2>
              <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Assign institutional governance leadership</span>
            </div>
          </div>

          {provisionResult && (
            <div style={{
              padding: '1rem',
              borderRadius: '8px',
              marginBottom: '1.25rem',
              background: provisionResult.success ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)',
              border: `1px solid ${provisionResult.success ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)'}`,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, fontSize: '0.9rem', color: provisionResult.success ? '#4ade80' : '#f87171' }}>
                <Check size={16} />
                {provisionResult.message}
              </div>
              {provisionResult.success && provisionResult.temp_password && (
                <div style={{ marginTop: '0.75rem', fontSize: '0.85rem' }}>
                  <div style={{ color: '#94a3b8', marginBottom: '0.25rem' }}>Account: <strong style={{ color: '#fff' }}>{provisionResult.email}</strong></div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.5rem' }}>
                    <span style={{ color: '#94a3b8' }}>Password:</span>
                    <code style={{ background: '#1e293b', padding: '4px 8px', borderRadius: '4px', color: '#38bdf8', fontFamily: 'monospace', fontWeight: 'bold' }}>
                      {provisionResult.temp_password}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(provisionResult.temp_password!)}
                      style={{ background: 'transparent', border: 'none', color: '#a78bfa', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                      title="Copy Password"
                    >
                      <Copy size={15} />
                    </button>
                  </div>
                  <p style={{ marginTop: '0.75rem', fontSize: '0.75rem', color: '#a78bfa' }}>
                    The Head Admin can now sign in immediately at <code>/login</code> to enter their University Admin Portal.
                  </p>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleProvision} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <label htmlFor="ha-name" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#cbd5e1', marginBottom: '0.35rem' }}>
                Full Name *
              </label>
              <input
                id="ha-name"
                type="text"
                required
                placeholder="e.g. Dr. Amina Malik"
                value={name}
                onChange={(e) => setName(e.target.value)}
                style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', background: '#0f172a', border: '1px solid #334155', color: '#fff' }}
              />
            </div>

            <div>
              <label htmlFor="ha-email" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#cbd5e1', marginBottom: '0.35rem' }}>
                University Email *
              </label>
              <input
                id="ha-email"
                type="email"
                required
                placeholder="e.g. amina.malik@nu.edu.pk"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', background: '#0f172a', border: '1px solid #334155', color: '#fff' }}
              />
            </div>

            <div>
              <label htmlFor="ha-dept" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#cbd5e1', marginBottom: '0.35rem' }}>
                Department
              </label>
              <select
                id="ha-dept"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', background: '#0f172a', border: '1px solid #334155', color: '#fff' }}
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
              <label htmlFor="ha-pwd" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#cbd5e1', marginBottom: '0.35rem' }}>
                Temporary Password <span style={{ color: '#94a3b8', fontWeight: 'normal' }}>(optional)</span>
              </label>
              <input
                id="ha-pwd"
                type="text"
                placeholder="Leave blank to auto-generate"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', background: '#0f172a', border: '1px solid #334155', color: '#fff' }}
              />
            </div>

            <button
              type="submit"
              disabled={provisioning}
              style={{
                marginTop: '0.5rem',
                background: 'linear-gradient(135deg, #7c3aed, #6366f1)',
                color: '#fff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.75rem',
                fontWeight: 600,
                fontSize: '0.9rem',
                cursor: provisioning ? 'not-allowed' : 'pointer',
                opacity: provisioning ? 0.7 : 1,
              }}
            >
              {provisioning ? 'Provisioning Head Admin...' : 'Provision Head Admin'}
            </button>
          </form>
        </Card>

        {/* Info & Separation Note */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <Card>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '1rem' }}>
              <ShieldCheck size={22} color="#a78bfa" />
              <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#fff', fontWeight: 600 }}>Role Isolation Matrix</h3>
            </div>
            <div style={{ fontSize: '0.875rem', color: '#cbd5e1', lineHeight: '1.6' }}>
              <p style={{ marginBottom: '0.75rem' }}>
                <strong>Super Admin:</strong> Manages AI model training/calibration, web scraper jobs, cluster health, and head administrator provisioning.
              </p>
              <p style={{ marginBottom: '0.75rem' }}>
                <strong>University Admin (Head Admin):</strong> Oversees the institutional student admissions, curriculum course catalog, course capacities &amp; waitlists, and syllabus OCR uploads.
              </p>
              <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.8rem' }}>
                University Administrators log in directly to their dedicated <strong>/admin/access</strong> workspace without crossing over into ML engine telemetry or system scraping controls.
              </p>
            </div>
          </Card>

          <Card>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#fff', fontWeight: 600 }}>Admin Accounts Status</h3>
              <button
                type="button"
                onClick={() => void loadAdmins()}
                style={{ background: 'transparent', border: 'none', color: '#a78bfa', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.8rem' }}
              >
                <RefreshCw size={14} /> Refresh
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', textAlign: 'center' }}>
              <div style={{ background: '#0f172a', padding: '1rem', borderRadius: '8px', border: '1px solid #1e293b' }}>
                <div style={{ fontSize: '1.75rem', fontWeight: 700, color: '#38bdf8' }}>{admins.length}</div>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.25rem' }}>Registered Admins</div>
              </div>
              <div style={{ background: '#0f172a', padding: '1rem', borderRadius: '8px', border: '1px solid #1e293b' }}>
                <div style={{ fontSize: '1.75rem', fontWeight: 700, color: '#4ade80' }}>
                  {admins.filter(a => a.is_active !== false).length}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.25rem' }}>Active Admins</div>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Admin Users Table */}
      <Section title="Provisioned University Administrators">
        <Card>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem', color: '#ffffff' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #334155', textAlign: 'left', color: '#e2e8f0' }}>
                  <th style={{ padding: '0.75rem', color: '#e2e8f0' }}>Administrator</th>
                  <th style={{ padding: '0.75rem', color: '#e2e8f0' }}>Department</th>
                  <th style={{ padding: '0.75rem', color: '#e2e8f0' }}>Status</th>
                  <th style={{ padding: '0.75rem', color: '#e2e8f0' }}>Provisioned Date</th>
                  <th style={{ padding: '0.75rem', color: '#e2e8f0' }}>Last Login</th>
                  <th style={{ padding: '0.75rem', textAlign: 'right', color: '#e2e8f0' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr>
                    <td colSpan={6} style={{ padding: '2rem', textAlign: 'center', color: '#e2e8f0', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                      Loading administrator roster...
                    </td>
                  </tr>
                )}
                {!loading && admins.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ padding: '2rem', textAlign: 'center', color: '#e2e8f0', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                      No university administrators provisioned yet. Use the form above to provision the Head Admin.
                    </td>
                  </tr>
                )}
                {!loading && admins.map((admin) => (
                  <tr key={admin.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                    <td style={{ padding: '0.75rem', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                      <div style={{ fontWeight: 600, color: '#fff' }}>{admin.full_name}</div>
                      <div style={{ fontSize: '0.75rem', color: '#e2e8f0' }}>{admin.email}</div>
                    </td>
                    <td style={{ padding: '0.75rem', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                      <span style={{ color: '#ffffff' }}>{admin.department || 'Computer Science'}</span>
                    </td>
                    <td style={{ padding: '0.75rem', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                      <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                        <Badge
                          value={admin.is_active !== false ? 'Active' : 'Inactive'}
                          color={admin.is_active !== false ? '#16a34a' : '#dc2626'}
                        />
                        {admin.is_head_admin && <Badge value="Head Admin" color="#7c3aed" />}
                        {admin.locked_until && <Badge value="Locked" color="#ea580c" />}
                      </div>
                    </td>
                    <td style={{ padding: '0.75rem', color: '#e2e8f0', fontSize: '0.8rem', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                      {admin.created_at ? new Date(admin.created_at).toLocaleDateString() : '—'}
                    </td>
                    <td style={{ padding: '0.75rem', color: '#e2e8f0', fontSize: '0.8rem', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                      {formatLocalTime(admin.last_login_at, 'Never')}
                    </td>
                    <td style={{ padding: '0.75rem', textAlign: 'right', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                      <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                        {admin.locked_until && (
                          <button
                            type="button"
                            onClick={() => void unlockAccount(admin)}
                            title="Unlock Account"
                            style={{ background: 'rgba(234,88,12,0.15)', border: '1px solid #ea580c', color: '#ea580c', borderRadius: '6px', padding: '4px 8px', cursor: 'pointer', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                          >
                            <Unlock size={13} /> Unlock
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void toggleActive(admin)}
                          style={{
                            background: admin.is_active !== false ? 'rgba(239,68,68,0.1)' : 'rgba(34,197,94,0.1)',
                            border: `1px solid ${admin.is_active !== false ? '#ef4444' : '#22c55e'}`,
                            color: admin.is_active !== false ? '#f87171' : '#4ade80',
                            borderRadius: '6px',
                            padding: '4px 8px',
                            cursor: 'pointer',
                            fontSize: '0.75rem',
                          }}
                        >
                          {admin.is_active !== false ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </Section>

      <footer style={{ marginTop: '3rem', textAlign: 'center', color: '#cbd5e1', fontSize: '0.75rem' }}>
        NexCareer provides guidance; it does not guarantee job placement or replace human counselors.
      </footer>
    </main>
  );
}

