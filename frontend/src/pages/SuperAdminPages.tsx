/**
 * NexCareer — Super Admin pages (Phase 11).
 *
 * Pages:
 *  - SuperAdminModelsPage   /super/models
 *  - SuperAdminScraperPage  /super/scraper
 *  - SuperAdminSystemPage   /super/system
 */
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { api } from '../api/client';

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
      <h2 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '1rem', color: '#7c3aed' }}>{title}</h2>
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

// ── Super Admin: Models & Training ────────────────────────────────────────────

export function SuperAdminModelsPage() {
  const [models, setModels] = useState<ModelItem[]>([]);
  const [runs, setRuns] = useState<TrainingRunItem[]>([]);
  const [trainingLog, setTrainingLog] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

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
      setTrainingLog(`Training run started: ${runId}\n`);
      // Stream SSE
      const es = new EventSource(`/api/v1/superadmin/training-runs/${runId}/stream`);
      es.onmessage = (e) => {
        const data = JSON.parse(e.data) as { progress_pct: number; status: string; logs?: string[] };
        setTrainingLog(prev => prev + `[${data.progress_pct}%] ${data.status} - ${(data.logs || []).slice(-1)[0] || ''}\n`);
        if (data.status === 'completed' || data.status === 'failed') {
          es.close();
          fetchData();
        }
      };
      es.onerror = () => es.close();
    } catch (e: unknown) {
      setError(getErrorMessage(e, 'Failed to trigger retraining'));
    } finally {
      setLoading(false);
    }
  };

  const rollback = async (modelName: string, version: string) => {
    try {
      await api.post(`/superadmin/models/${modelName}/rollback/${version}`);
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
    <main style={{ minHeight: '100vh', background: '#0f0a1a', color: '#e2e8f0', padding: '2rem', fontFamily: 'Inter, sans-serif' }}>
      <h1 style={{ fontSize: '2rem', fontWeight: 700, marginBottom: '0.5rem', background: 'linear-gradient(135deg, #7c3aed, #06b6d4)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
        AI Model Management
      </h1>
      {error && <div style={{ color: '#ef4444', marginBottom: '1rem', padding: '0.75rem', background: 'rgba(239,68,68,0.1)', borderRadius: '8px' }}>{error}</div>}

      {Object.entries(byName).length === 0 && !loading && (
        <Card><p style={{ color: '#94a3b8' }}>No model versions found. Train a model to get started.</p></Card>
      )}

      {Object.entries(byName).map(([name, versions]) => (
        <Section key={name} title={`${name} (${versions.length} versions)`}>
          <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
            <button
              id={`retrain-${name}`}
              onClick={() => triggerRetrain(name)}
              disabled={loading}
              style={{ background: '#7c3aed', color: '#fff', border: 'none', borderRadius: '8px', padding: '0.5rem 1.25rem', cursor: 'pointer', fontWeight: 600 }}
            >
              {loading ? '...' : 'Retrain Now'}
            </button>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(124,58,237,0.2)' }}>
                  {['Version', 'Status', 'Trained On', 'Rows', 'Accuracy', 'macro_F1', 'Promoted By'].map(h => (
                    <th key={h} style={{ textAlign: 'left', padding: '0.5rem', color: '#94a3b8', fontWeight: 500 }}>{h}</th>
                  ))}
                  <th style={{ color: '#94a3b8', fontWeight: 500, padding: '0.5rem' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {versions.map((v) => (
                  <tr key={v.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                    <td style={{ padding: '0.5rem' }}>{v.version}</td>
                    <td style={{ padding: '0.5rem' }}><Badge value={v.status} color={statusColor(v.status)} /></td>
                    <td style={{ padding: '0.5rem' }}>{v.trained_on}</td>
                    <td style={{ padding: '0.5rem' }}>{v.n_rows}</td>
                    <td style={{ padding: '0.5rem' }}>{v.metrics?.accuracy?.toFixed(3) ?? '-'}</td>
                    <td style={{ padding: '0.5rem' }}>{v.metrics?.macro_f1?.toFixed(3) ?? '-'}</td>
                    <td style={{ padding: '0.5rem' }}>{v.promoted_by ?? '-'}</td>
                    <td style={{ padding: '0.5rem' }}>
                      {v.status !== 'active' && (
                        <button
                          id={`rollback-${v.id}`}
                          onClick={() => rollback(name, v.version)}
                          style={{ background: 'transparent', color: '#7c3aed', border: '1px solid #7c3aed', borderRadius: '6px', padding: '2px 10px', cursor: 'pointer', fontSize: '0.75rem' }}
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
      ))}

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
              <span style={{ fontWeight: 600 }}>{run.model_name}</span>
              <span style={{ color: '#94a3b8', fontSize: '0.875rem' }}>
                {run.started_at ? new Date(run.started_at).toLocaleString() : '-'}
              </span>
              <span style={{ color: '#94a3b8', fontSize: '0.875rem' }}>{run.progress_pct}%</span>
            </div>
          </Card>
        ))}
        {runs.length === 0 && <p style={{ color: '#94a3b8' }}>No training runs yet.</p>}
      </Section>
    </main>
  );
}

// ── Super Admin: Scraper Governance ──────────────────────────────────────────

export function SuperAdminScraperPage() {
  const [schedules, setSchedules] = useState<ScraperScheduleItem[]>([]);
  const [runs, setRuns] = useState<ScrapeRunItem[]>([]);
  const [error, setError] = useState('');

  const fetch = () => {
    api.get<{ items: ScraperScheduleItem[] }>('/superadmin/scraper/schedules').then(r => setSchedules(r.data.items)).catch(() => {});
    api.get<{ items: ScrapeRunItem[] }>('/superadmin/scraper/runs?page_size=20').then(r => setRuns(r.data.items)).catch(() => {});
  };

  useEffect(() => { fetch(); }, []);

  const runNow = async (source: string) => {
    try {
      await api.post('/superadmin/scraper/run', { source });
      fetch();
    } catch (e: unknown) {
      setError(getErrorMessage(e, 'Failed to trigger run'));
    }
  };

  const toggle = async (source: string, enabled: boolean) => {
    await api.post(`/superadmin/scraper/sources/${source}/toggle`, { enabled }).catch(() => {});
    fetch();
  };

  return (
    <main style={{ minHeight: '100vh', background: '#0f0a1a', color: '#e2e8f0', padding: '2rem', fontFamily: 'Inter, sans-serif' }}>
      <h1 style={{ fontSize: '2rem', fontWeight: 700, marginBottom: '0.5rem', background: 'linear-gradient(135deg, #7c3aed, #06b6d4)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
        Scraper Governance
      </h1>
      {error && <div style={{ color: '#ef4444', marginBottom: '1rem', padding: '0.75rem', background: 'rgba(239,68,68,0.1)', borderRadius: '8px' }}>{error}</div>}

      <Section title="Scraper Schedules">
        {schedules.length === 0 && <p style={{ color: '#94a3b8' }}>No schedules configured.</p>}
        {schedules.map((s) => (
          <Card key={s.source}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div>
                <strong style={{ fontSize: '1rem' }}>{s.source}</strong>
                <span style={{ color: '#94a3b8', marginLeft: '0.75rem', fontSize: '0.875rem' }}>{s.cron}</span>
                <Badge value={s.enabled ? 'enabled' : 'disabled'} color={s.enabled ? '#22c55e' : '#6b7280'} />
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  id={`toggle-${s.source}`}
                  onClick={() => toggle(s.source, !s.enabled)}
                  style={{ background: 'transparent', border: '1px solid rgba(124,58,237,0.4)', color: '#e2e8f0', borderRadius: '8px', padding: '0.4rem 0.75rem', cursor: 'pointer' }}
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

      <Section title="Run History">
        {runs.length === 0 && <p style={{ color: '#94a3b8' }}>No scrape runs yet.</p>}
        {runs.map((run) => (
          <Card key={run.id}>
            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <Badge value={run.status} color={statusColor(run.status)} />
              <strong>{run.source}</strong>
              <span style={{ color: '#94a3b8', fontSize: '0.875rem' }}>{run.started_at ? new Date(run.started_at).toLocaleString() : ''}</span>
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

  return (
    <main style={{ minHeight: '100vh', background: '#0f0a1a', color: '#e2e8f0', padding: '2rem', fontFamily: 'Inter, sans-serif' }}>
      <h1 style={{ fontSize: '2rem', fontWeight: 700, marginBottom: '0.5rem', background: 'linear-gradient(135deg, #7c3aed, #06b6d4)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
        System & Audit
      </h1>
      {error && <div style={{ color: '#ef4444', marginBottom: '1rem', padding: '0.75rem', background: 'rgba(239,68,68,0.1)', borderRadius: '8px' }}>{error}</div>}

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
        {auditLogs.length === 0 && <p style={{ color: '#94a3b8' }}>No audit records found.</p>}
        {auditLogs.map((log) => (
          <Card key={log.id}>
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap', fontSize: '0.875rem' }}>
              <span style={{ color: '#94a3b8' }}>{log.created_at ? new Date(log.created_at).toLocaleString() : ''}</span>
              <Badge value={log.role || 'system'} color="#7c3aed" />
              <strong>{log.action}</strong>
              <span style={{ color: '#94a3b8' }}>{log.resource_type}:{log.resource_id}</span>
            </div>
          </Card>
        ))}
      </Section>

      <footer style={{ marginTop: '3rem', textAlign: 'center', color: '#4b5563', fontSize: '0.75rem' }}>
        NexCareer provides guidance; it does not guarantee job placement or replace human counselors.
      </footer>
    </main>
  );
}
