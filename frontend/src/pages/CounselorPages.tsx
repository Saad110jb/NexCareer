import { useEffect, useState, type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  Check,
  Clock,
  Download,
  FileText,
  ListTodo,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuthStore } from '../store/authStore';
import { CounselorShell, type CounselorSection } from '../components/CounselorShell';

type CounselorStudent = { id: string; full_name: string; batch?: string; department?: string };
type ActionItem = { id: string; task: string; priority?: string; completed?: boolean };

type CounselorOverview = {
  student: CounselorStudent;
  profile: { cgpa?: number; current_semester?: number; profile_completeness?: number };
  prediction?: { top_paths?: { career_id: string; probability: number }[] };
  gap?: { coverage_pct?: number; required?: { skill_id: string; gap: number; priority: number }[] };
  recommendations?: {
    id?: string;
    items?: { course_id: string; title: string; score: number }[];
    orphaned_overrides?: unknown[];
  };
  risk_flags?: { id: string; severity: string; types: string[]; status: string }[];
  notes?: {
    id: string;
    body: string;
    visibility: string;
    tags?: string[];
    action_items?: ActionItem[];
    created_at: string;
  }[];
  enrollments?: {
    id?: string;
    _id?: string;
    course_id?: string;
    course_code?: string;
    course_title?: string;
    credit_hours?: number;
    enrolled_at?: string;
  }[];
};

type MeetingItem = {
  id?: string;
  _id?: string;
  title: string;
  scheduled_at: string;
  duration_min: number;
  meeting_type: 'in_person' | 'virtual';
  location_or_url: string;
  agenda?: string;
  status: 'requested' | 'scheduled' | 'completed' | 'cancelled';
  initiated_by?: string;
};

type AiBriefing = {
  source?: string;
  model?: string;
  briefing_bullets?: string[];
  generated_at?: string;
};

function sanitizeText(raw: string): string {
  // Remove raw MongoDB 24-char hex ObjectIDs and raw markdown asterisks
  return raw
    .replace(/\b[0-9a-fA-F]{24}\b/g, 'Competency Skill')
    .replace(/\*\*(.*?)\*\*/g, '$1');
}

function renderFormattedText(raw: string): ReactNode {
  const cleaned = raw.replace(/\b[0-9a-fA-F]{24}\b/g, 'Competency Skill');
  const parts = cleaned.split(/(\[CRITICAL RISK\]|\[AT RISK\]|\*\*.*?\*\*)/g);
  return parts.map((part, idx) => {
    if (part === '[CRITICAL RISK]' || part === '[AT RISK]') {
      return (
        <span
          key={idx}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[0.6875rem] font-bold uppercase tracking-wide bg-[#DC2626]/12 text-[#DC2626] dark:bg-[#EF4444]/20 dark:text-[#F87171] mr-1"
        >
          {part.replace(/[[\]]/g, '')}
        </span>
      );
    }
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-[#0B1F33] dark:text-[#F1F5F9]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function formatCareerLabel(id: string): string {
  return id
    .split(/[_-]+/)
    .map((p) => (p.toLowerCase() === 'ai' ? 'AI' : p.toLowerCase() === 'ml' ? 'ML' : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(' ');
}

export function CounselorDashboardPage() {
  const user = useAuthStore((state) => state.user);
  const [section, setSection] = useState<CounselorSection>('support');
  const [students, setStudents] = useState<CounselorStudent[]>([]);
  const [rosterSearch, setRosterSearch] = useState('');
  const [selected, setSelected] = useState('');
  const [overview, setOverview] = useState<CounselorOverview | null>(null);
  const [alignment, setAlignment] = useState<{
    alignment_score: number;
    courses: { course_code: string; course_title: string; label: string; similarity: number }[];
    data_stale: boolean;
  } | null>(null);
  const [overrideStates, setOverrideStates] = useState<Record<string, 'approved' | 'rejected'>>({});
  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'queued'>('idle');
  const [directionBarsReady, setDirectionBarsReady] = useState(false);
  const [newlySavedNoteId, setNewlySavedNoteId] = useState<string | null>(null);

  // Notes state
  const [note, setNote] = useState('');
  const [visibility, setVisibility] = useState<'counselor_only' | 'shared'>('counselor_only');
  const [selectedTag, setSelectedTag] = useState('');
  const [actionItems, setActionItems] = useState<ActionItem[]>([]);
  const [newActionText, setNewActionText] = useState('');

  // Meetings state
  const [meetings, setMeetings] = useState<MeetingItem[]>([]);
  const [showMeetingModal, setShowMeetingModal] = useState(false);
  const [meetingTitle, setMeetingTitle] = useState('1-on-1 Academic & Career Review');
  const [meetingDate, setMeetingDate] = useState('');
  const [meetingTime, setMeetingTime] = useState('14:00');
  const [meetingDuration, setMeetingDuration] = useState(30);
  const [meetingType, setMeetingType] = useState<'in_person' | 'virtual'>('in_person');
  const [meetingLocation, setMeetingLocation] = useState('Room 304, CS Dept');
  const [meetingAgenda, setMeetingAgenda] = useState('');

  // AI Briefing state
  const [briefing, setBriefing] = useState<AiBriefing | null>(null);
  const [loadingBriefing, setLoadingBriefing] = useState(false);
  const [showBriefingCard, setShowBriefingCard] = useState(false);

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [reportState, setReportState] = useState('');

  // Automation states: Real-Time Alerts, Post-Session Extraction, Batch At-Risk Screening
  const [alerts, setAlerts] = useState<
    { id: string; title: string; body: string; student_id?: string; student_name?: string; created_at: string }[]
  >([]);
  const [extractingId, setExtractingId] = useState<string | null>(null);
  const [cohortRows, setCohortRows] = useState<
    {
      id: string;
      full_name: string;
      batch?: string;
      department?: string;
      cgpa: number | null;
      current_semester?: number;
      gap_coverage_pct: number;
      alignment_score: number;
      risk_flags_count: number;
      at_risk: boolean;
      at_risk_reasons: string[];
    }[]
  >([]);
  const [riskFilter, setRiskFilter] = useState<'all' | 'at_risk' | 'low_cgpa' | 'low_gap' | 'misaligned'>('all');

  useEffect(() => {
    api
      .get('/counselor/students?page=1&page_size=100')
      .then(({ data }) => {
        setStudents(data.items ?? []);
        if (data.items?.[0]) setSelected(data.items[0].id);
      })
      .catch(() => setError('Assigned students could not be loaded.'));

    api
      .get('/notifications?unread=true&page_size=10')
      .then(({ data }) => setAlerts(data?.items ?? []))
      .catch(() => {});

    api
      .get('/counselor/cohort-analytics')
      .then(({ data }) => setCohortRows(data?.items ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selected) return;
    setBriefing(null);
    setShowBriefingCard(false);
    setOverrideStates({});
    setSyncState('idle');
    setDirectionBarsReady(false);
    Promise.all([
      api.get(`/counselor/students/${selected}/overview`).then(({ data }) => {
        setOverview(data);
        const initialOverrides: Record<string, 'approved' | 'rejected'> = {};
        const eff = (data?.recommendations?.effective_items ?? []) as { course_id: string; counselor_override?: string }[];
        const raw = (data?.recommendations?.items ?? []) as { course_id: string }[];
        const effIds = new Set(eff.map((e) => String(e.course_id)));
        for (const item of eff) {
          if (item.counselor_override === 'approve' || item.counselor_override === 'modify') {
            initialOverrides[String(item.course_id)] = 'approved';
          }
        }
        for (const item of raw) {
          if (eff.length > 0 && !effIds.has(String(item.course_id))) {
            initialOverrides[String(item.course_id)] = 'rejected';
          }
        }
        setOverrideStates(initialOverrides);
        requestAnimationFrame(() => requestAnimationFrame(() => setDirectionBarsReady(true)));
      }),
      api.get(`/counselor/students/${selected}/alignment`).then(({ data }) => setAlignment(data)),
      api
        .get(`/counselor/meetings?student_id=${selected}`)
        .then(({ data }) => setMeetings(data.items ?? []))
        .catch(() => setMeetings([])),
    ]).catch(() => setError('Student details could not be loaded.'));
  }, [selected]);

  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'counselor' && user.role !== 'super_admin') {
    return <Navigate to="/dashboard" replace />;
  }

  async function fetchAiBriefing() {
    if (!selected) return;
    setLoadingBriefing(true);
    setError('');
    try {
      const { data } = await api.get(`/counselor/students/${selected}/ai-briefing`);
      setBriefing(data);
      setShowBriefingCard(true);
    } catch {
      setError('Could not generate AI Pre-Meeting Briefing right now.');
    } finally {
      setLoadingBriefing(false);
    }
  }

  function handleAddActionItem() {
    if (!newActionText.trim()) return;
    const item: ActionItem = {
      id: `act-${Date.now()}`,
      task: newActionText.trim(),
      priority: 'high',
      completed: false,
    };
    setActionItems([...actionItems, item]);
    setNewActionText('');
  }

  function removeActionItem(id: string) {
    setActionItems(actionItems.filter((i) => i.id !== id));
  }

  async function addNote() {
    if (!selected || !note.trim()) return;
    try {
      const payload: {
        body: string;
        visibility: 'counselor_only' | 'shared';
        tags: string[];
        action_items?: ActionItem[];
      } = {
        body: note,
        visibility,
        tags: selectedTag ? [selectedTag] : [],
      };
      if (actionItems.length > 0) {
        payload.action_items = actionItems;
      }
      const { data: createdNote } = await api.post(`/counselor/students/${selected}/notes`, payload);
      const { data } = await api.get(`/counselor/students/${selected}/overview`);
      const nextNotes = Array.isArray(data?.notes) ? [...data.notes] : [...(overview?.notes ?? [])];
      if (createdNote && !nextNotes.some((n) => n.id === createdNote.id)) {
        nextNotes.unshift(createdNote);
      }
      if (createdNote?.id) {
        setNewlySavedNoteId(createdNote.id);
        window.setTimeout(() => setNewlySavedNoteId(null), 1400);
      }
      if (data) {
        setOverview({ ...data, notes: nextNotes });
      } else if (overview) {
        setOverview({ ...overview, notes: nextNotes });
      }
      setNote('');
      setActionItems([]);
      setSuccessMsg('Note and action items saved successfully!');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch {
      setError('Note could not be saved.');
    }
  }

  async function toggleNoteAction(noteId: string, actionId: string, currentCompleted: boolean) {
    try {
      await api.post('/counselor/notes/toggle-action', {
        note_id: noteId,
        action_item_id: actionId,
        completed: !currentCompleted,
      });
      const { data } = await api.get(`/counselor/students/${selected}/overview`);
      setOverview(data);
    } catch {
      setError('Action item status could not be updated.');
    }
  }

  async function scheduleMeeting() {
    if (!selected || !meetingDate || !meetingTime) {
      setError('Please provide meeting date and time.');
      return;
    }
    try {
      const payload = {
        student_id: selected,
        title: meetingTitle,
        scheduled_at: `${meetingDate}T${meetingTime}:00`,
        duration_min: meetingDuration,
        meeting_type: meetingType,
        location_or_url: meetingLocation,
        agenda: meetingAgenda,
      };
      const { data } = await api.post('/counselor/meetings', payload);
      setMeetings([data, ...meetings]);
      setShowMeetingModal(false);
      setMeetingAgenda('');
      setSuccessMsg('Meeting scheduled successfully!');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch {
      setError('Failed to schedule meeting.');
    }
  }

  async function markAlertRead(alertId: string) {
    setAlerts((prev) => prev.filter((a) => a.id !== alertId));
    await api.post(`/notifications/${alertId}/read`).catch(() => {});
  }

  async function extractSessionActions(meetingId: string) {
    setExtractingId(meetingId);
    setError('');
    try {
      const { data } = await api.post(`/counselor/meetings/${meetingId}/extract-actions`);
      if (data.summary_note) setNote(data.summary_note);
      if (Array.isArray(data.action_items) && data.action_items.length > 0) {
        setActionItems(data.action_items);
      }
      setVisibility('shared');
      setSection('support');
      setSuccessMsg(`Extracted ${data.action_items?.length ?? 0} action items from session (${data.source}). Review & save below.`);
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch {
      setError('Could not extract action items from this session.');
    } finally {
      setExtractingId(null);
    }
  }

  async function updateMeetingStatus(meetingId: string, newStatus: string) {
    try {
      await api.patch(`/counselor/meetings/${meetingId}`, { status: newStatus });
      setMeetings(
        meetings.map((m) =>
          (m.id || m._id) === meetingId ? { ...m, status: newStatus as MeetingItem['status'] } : m
        )
      );
      setSuccessMsg(`Meeting marked as ${newStatus}.`);
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch {
      setError('Could not update meeting status.');
    }
  }

  async function requestTranscriptSync() {
    if (!selected) return;
    setSyncState('syncing');
    try {
      await api.post(`/counselor/students/${selected}/flags`, {
        type: 'stale_profile',
        severity: 'med',
        details: { source: 'counselor_sync_request' },
      });
      setSyncState('queued');
      setSuccessMsg('Transcript sync request sent to student.');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch {
      setSyncState('idle');
      setError('Could not queue transcript sync.');
    }
  }

  async function setFlag(type: string) {
    if (!selected) return;
    try {
      await api.post(`/counselor/students/${selected}/flags`, {
        type,
        severity: 'med',
        details: { source: 'counselor_review' },
      });
      const { data } = await api.get(`/counselor/students/${selected}/overview`);
      setOverview(data);
      setSuccessMsg(`Risk flag "${type.replaceAll('_', ' ')}" saved.`);
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch {
      setError('Risk flag could not be saved.');
    }
  }

  async function resolveFlag(flagId: string) {
    if (!selected) return;
    try {
      await api.post(`/counselor/risk-flags/${flagId}/resolve`, {});
      const { data } = await api.get(`/counselor/students/${selected}/overview`);
      setOverview(data);
      setSuccessMsg('Risk flag resolved.');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch {
      setError('Could not resolve risk flag.');
    }
  }

  async function override(item: { course_id: string; title: string }, action: 'approve' | 'reject') {
    if (!selected || !overview?.recommendations?.id) return;
    try {
      await api.post(`/counselor/students/${selected}/overrides`, {
        recommendation_id: overview.recommendations.id,
        action,
        item_ref: item.course_id,
        payload: action === 'approve' ? { title: item.title } : {},
        note: action === 'approve' ? 'Approved after counselor review.' : 'Rejected after counselor review.',
      });
      setOverrideStates((prev) => ({
        ...prev,
        [item.course_id]: action === 'approve' ? 'approved' : 'rejected',
      }));
      const { data } = await api.get(`/counselor/students/${selected}/overview`);
      setOverview(data);
      setSuccessMsg(`Course ${action === 'approve' ? 'approved' : 'dismissed'}.`);
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch {
      setError('Recommendation override could not be saved.');
    }
  }

  async function downloadReport() {
    setReportState('generating');
    try {
      const { data } = await api.post('/counselor/reports', {
        type: 'student_progress',
        batch: 'ALL',
        format: 'csv',
      });
      setReportState(data.status);
      if (data.status === 'completed') {
        await fetchReport(data.id);
        setSuccessMsg('All assigned students CSV downloaded.');
        setTimeout(() => setSuccessMsg(''), 3000);
      }
    } catch {
      setReportState('');
      setError('Report could not be generated.');
    }
  }

  async function fetchReport(rId: string) {
    try {
      const state = await api.get(`/counselor/reports/${rId}/status`);
      if (state.data.status !== 'completed') {
        setReportState(state.data.status);
        return;
      }
      const { data } = await api.get(`/counselor/reports/${rId}/download`, { responseType: 'blob' });
      const blob = data instanceof Blob ? data : new Blob([data], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `all-students-progress-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setReportState('completed');
    } catch {
      setError('Report is not ready to download yet.');
    }
  }

  const filteredStudents = students.filter((s) => {
    const q = rosterSearch.toLowerCase();
    return (
      !q ||
      s.full_name.toLowerCase().includes(q) ||
      (s.batch || '').toLowerCase().includes(q) ||
      (s.department || '').toLowerCase().includes(q)
    );
  });

  const cgpaValue = overview?.profile?.cgpa;
  const isAtRisk =
    (cgpaValue !== undefined && cgpaValue < 2.5) ||
    (overview?.gap?.coverage_pct !== undefined && overview.gap.coverage_pct < 30) ||
    (overview?.risk_flags?.length ?? 0) > 0;

  return (
    <CounselorShell active={section} onSelectSection={setSection}>
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-[8px] border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#450A0A]/40 px-4 py-2.5 text-[0.875rem] text-[#B91C1C] dark:text-[#FCA5A5] flex items-center justify-between"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError('')}
            className="border-0 bg-transparent text-current cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="mb-4 rounded-[8px] border border-[#4CB034]/30 bg-[#4CB034]/10 px-4 py-2.5 text-[0.875rem] text-[#338221] dark:text-[#4CB034] font-medium">
          {successMsg}
        </div>
      )}

      {/* Real-Time Student Activity Alerts */}
      {alerts.length > 0 && (
        <div className="mb-4 rounded-[10px] border border-[#0F4C81]/25 dark:border-[#2563EB]/40 bg-white dark:bg-[#111722] p-3.5 space-y-2">
          <div className="flex items-center justify-between text-[0.75rem] font-semibold uppercase tracking-wider text-[#0F4C81] dark:text-[#60A5FA]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#4CB034]" />
              Student Activity Alerts ({alerts.length})
            </span>
          </div>
          <div className="space-y-1.5">
            {alerts.slice(0, 4).map((al) => (
              <div
                key={al.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] px-3 py-2 text-[0.8125rem]"
              >
                <div className="min-w-0">
                  <strong className="text-[#0B1F33] dark:text-[#F1F5F9]">{al.title}</strong>
                  {al.student_name && (
                    <span className="ml-1.5 text-[#0F4C81] dark:text-[#60A5FA] font-medium">
                      ({al.student_name})
                    </span>
                  )}
                  <span className="ml-2 text-[#52606D] dark:text-[#94A3B8]">{al.body}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {al.student_id && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(al.student_id!);
                        setSection('support');
                        void markAlertRead(al.id);
                      }}
                      className="text-[0.75rem] font-semibold text-[#0F4C81] dark:text-[#60A5FA] hover:underline border-0 bg-transparent cursor-pointer"
                    >
                      View student
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void markAlertRead(al.id)}
                    aria-label="Dismiss alert"
                    className="text-[#829AB1] hover:text-[#0B1F33] dark:hover:text-[#F1F5F9] border-0 bg-transparent cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW 1: STUDENT SUPPORT (Master-Detail 12-Column Split) */}
      {section === 'support' && (
        <>
          <div className="page-heading flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1>Student support</h1>
              <p className="mt-1 text-[0.875rem] text-[#52606D] dark:text-[#94A3B8]">
                Assigned cohort dossiers, degree audit metrics, and advising notes.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                className="button-secondary compact inline-flex items-center gap-1.5 text-[0.78rem] px-3 py-1.5 cursor-pointer"
                onClick={() => void downloadReport()}
                disabled={reportState === 'generating'}
              >
                <Download size={14} /> {reportState === 'generating' ? 'Exporting CSV…' : 'Export All Students CSV'}
              </button>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E6EC] dark:border-[#1E293B] bg-white dark:bg-[#111722] px-3 py-1 text-[0.75rem] font-semibold text-[#0B1F33] dark:text-[#F1F5F9] tabular-nums">
                <span className="h-1.5 w-1.5 rounded-full bg-[#4CB034]" />
                {students.length} Assigned
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Sticky Roster Panel (3 Cols) */}
            <aside className="lg:col-span-3 lg:sticky lg:top-[76px] rounded-[10px] border border-[#E2E6EC] dark:border-[#1E293B] bg-white dark:bg-[#111722] p-4 shadow-[0_1px_3px_rgba(11,31,51,0.04)]">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[0.875rem] font-semibold text-[#0B1F33] dark:text-[#F1F5F9] m-0">
                  Cohort Roster
                </h2>
                <span className="text-[0.75rem] font-medium text-[#52606D] dark:text-[#94A3B8] tabular-nums">
                  {filteredStudents.length}
                </span>
              </div>

              <div className="relative mb-3">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#829AB1] dark:text-[#64748B]"
                />
                <input
                  type="text"
                  placeholder="Search student or batch…"
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  className="w-full h-[36px] pl-8 pr-3 text-[0.8125rem] rounded-[8px] border border-[#CBD2D9] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] text-[#0B1F33] dark:text-[#F1F5F9]"
                />
              </div>

              <div className="space-y-1.5 max-h-[60vh] overflow-y-auto">
                {filteredStudents.map((student) => {
                  const active = selected === student.id;
                  const showRiskDot = active && isAtRisk;
                  return (
                    <button
                      key={student.id}
                      type="button"
                      onClick={() => {
                        setSelected(student.id);
                        setError('');
                      }}
                      className={`relative w-full text-left rounded-[8px] px-3 py-2.5 border transition-all duration-150 cursor-pointer ${
                        active
                          ? 'border-[#0F4C81] dark:border-[#2563EB] bg-[#0F4C81]/[0.06] dark:bg-[#2563EB]/15'
                          : 'border-transparent hover:bg-[#F0F4F8] dark:hover:bg-[#161E2E] bg-transparent'
                      }`}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#0F4C81] dark:bg-[#2563EB]"
                        />
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-[0.875rem] font-semibold text-[#0B1F33] dark:text-[#F1F5F9] truncate">
                          {student.full_name}
                        </strong>
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${
                            showRiskDot ? 'bg-[#F59E0B]' : 'bg-[#4CB034]'
                          }`}
                          title={showRiskDot ? 'Attention recommended' : 'On track'}
                        />
                      </div>
                      <span className="block text-[0.75rem] text-[#52606D] dark:text-[#94A3B8] truncate tabular-nums mt-0.5">
                        {student.batch ?? 'No batch'} · {student.department ?? 'No department'}
                      </span>
                    </button>
                  );
                })}
                {!filteredStudents.length && (
                  <p className="text-[0.8125rem] text-[#829AB1] dark:text-[#64748B] py-4 text-center">
                    No assigned students.
                  </p>
                )}
              </div>
            </aside>

            {/* Right Student Dossier (9 Cols) */}
            <div key={selected} className="lg:col-span-9 space-y-5 sp-route-stage">
              {overview ? (
                <>
                  {/* Header Bar */}
                  <section className="rounded-[10px] border border-[#E2E6EC] dark:border-[#1E293B] bg-white dark:bg-[#111722] p-5 shadow-[0_1px_3px_rgba(11,31,51,0.04)]">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="text-[0.75rem] font-medium text-[#52606D] dark:text-[#94A3B8] tabular-nums mb-1">
                          {overview.student.batch || 'Standard'} · {overview.student.department || 'Computer Science'}
                        </div>
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <h2 className="text-[1.375rem] font-bold text-[#0B1F33] dark:text-[#F1F5F9] m-0">
                            {overview.student.full_name}
                          </h2>
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#4CB034]/12 border border-[#4CB034]/25 px-2.5 py-0.5 text-[0.75rem] font-semibold text-[#338221] dark:text-[#4CB034] tabular-nums">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#4CB034]" />
                            {overview.profile.profile_completeness ?? 0}% Profile
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          className="button-secondary compact inline-flex items-center gap-1.5 px-3 py-2 text-[0.8125rem] font-medium cursor-pointer"
                          onClick={() => setShowMeetingModal(true)}
                        >
                          <Calendar size={14} /> Schedule Session
                        </button>
                        <button
                          type="button"
                          className="button-primary compact inline-flex items-center gap-1.5 px-3.5 py-2 text-[0.8125rem] font-semibold cursor-pointer"
                          onClick={() => void fetchAiBriefing()}
                          disabled={loadingBriefing}
                        >
                          <FileText size={14} strokeWidth={1.75} />
                          {loadingBriefing ? 'Synthesizing…' : 'AI Pre-Meeting Brief'}
                        </button>
                      </div>
                    </div>

                    {/* 4-Column KPI Strip */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-[#E2E6EC] dark:border-[#1E293B]">
                      <div className="rounded-[8px] border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] p-3">
                        <span className="block text-[0.6875rem] font-semibold uppercase tracking-wider text-[#829AB1] dark:text-[#64748B]">
                          CGPA
                        </span>
                        <div className="flex items-center gap-1.5 mt-1">
                          <strong className="text-[1.25rem] font-bold text-[#0B1F33] dark:text-[#F1F5F9] tabular-nums">
                            {overview.profile.cgpa?.toFixed(2) ?? '—'}
                          </strong>
                          {cgpaValue !== undefined && cgpaValue < 2.5 && (
                            <span title="Below 2.50 threshold" className="inline-flex">
                              <AlertTriangle size={15} className="text-[#D97706]" />
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="rounded-[8px] border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] p-3">
                        <span className="block text-[0.6875rem] font-semibold uppercase tracking-wider text-[#829AB1] dark:text-[#64748B]">
                          SEMESTER
                        </span>
                        <strong className="block mt-1 text-[1.25rem] font-bold text-[#0B1F33] dark:text-[#F1F5F9] tabular-nums">
                          {overview.profile.current_semester ?? '—'}
                        </strong>
                      </div>

                      <div className="rounded-[8px] border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] p-3">
                        <span className="block text-[0.6875rem] font-semibold uppercase tracking-wider text-[#829AB1] dark:text-[#64748B]">
                          GAP COVERAGE
                        </span>
                        <strong className="block mt-1 text-[1.25rem] font-bold text-[#0B1F33] dark:text-[#F1F5F9] tabular-nums">
                          {Math.round(overview.gap?.coverage_pct ?? 0)}%
                        </strong>
                      </div>

                      <div className="rounded-[8px] border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] p-3">
                        <span className="block text-[0.6875rem] font-semibold uppercase tracking-wider text-[#829AB1] dark:text-[#64748B]">
                          ALIGNMENT
                        </span>
                        {(() => {
                          const approvedCount = Object.values(overrideStates).filter((v) => v === 'approved').length;
                          const baseAlign = Math.round(alignment?.alignment_score ?? 0);
                          const projectedAlign = Math.min(100, baseAlign + approvedCount * 9);
                          return (
                            <div className="flex items-baseline gap-1.5 mt-1">
                              <strong className="text-[1.25rem] font-bold text-[#0B1F33] dark:text-[#F1F5F9] tabular-nums">
                                {projectedAlign}%
                              </strong>
                              {approvedCount > 0 && (
                                <span className="text-[0.72rem] font-semibold text-[#338221] dark:text-[#4CB034] tabular-nums">
                                  +{approvedCount * 9}%
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  </section>

                  {/* Data Freshness Banner */}
                  {alignment?.data_stale && (
                    syncState === 'queued' ? (
                      <div className="admin-domain-enter rounded-[8px] border border-[#4CB034]/30 bg-[#4CB034]/10 px-4 py-2.5 flex items-center justify-between gap-3 text-[0.8125rem] text-[#338221] dark:text-[#4CB034] font-medium">
                        <span className="inline-flex items-center gap-2">
                          <Check size={15} /> Sync request queued
                        </span>
                        <span className="text-[0.75rem] opacity-85">Student notified</span>
                      </div>
                    ) : (
                      <div className="rounded-[8px] border border-[#FCD34D]/60 dark:border-[#78350F] bg-[#FFFBEB] dark:bg-[#451A03]/40 px-4 py-2.5 flex items-center justify-between gap-3 text-[0.8125rem] text-[#92400E] dark:text-[#FCD34D]">
                        <div className="flex items-center gap-2">
                          <AlertTriangle size={15} className="shrink-0" />
                          <span>Enrollment data is older than 30 days.</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void requestTranscriptSync()}
                          disabled={syncState === 'syncing'}
                          className="inline-flex items-center gap-1.5 font-semibold text-[#0F4C81] dark:text-[#60A5FA] hover:underline border-0 bg-transparent cursor-pointer"
                        >
                          <RefreshCw size={12} className={syncState === 'syncing' ? 'animate-spin' : ''} />
                          {syncState === 'syncing' ? 'Requesting…' : 'Request transcript sync'}
                        </button>
                      </div>
                    )
                  )}

                  {/* AI Briefing Card */}
                  {showBriefingCard && briefing && (
                    <section className="rounded-[10px] border border-[#0F4C81]/25 dark:border-[#2563EB]/40 bg-white dark:bg-[#111722] p-5 shadow-[0_1px_3px_rgba(11,31,51,0.04)]">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <FileText size={16} strokeWidth={1.75} className="text-[#0F4C81] dark:text-[#60A5FA]" />
                          <strong className="text-[0.9375rem] font-semibold text-[#0B1F33] dark:text-[#F1F5F9]">
                            AI Counselor Copilot Briefing ({briefing.source || 'Local Qwen-LoRA'})
                          </strong>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowBriefingCard(false)}
                          className="h-7 w-7 rounded-md flex items-center justify-center text-[#52606D] hover:bg-[#F0F4F8] dark:hover:bg-[#161E2E] border-0 bg-transparent cursor-pointer"
                        >
                          <X size={15} />
                        </button>
                      </div>
                      <ul className="space-y-2 text-[0.875rem] text-[#52606D] dark:text-[#94A3B8] pl-0 list-none m-0">
                        {briefing.briefing_bullets?.map((bullet, idx) => (
                          <li
                            key={idx}
                            className="cn-brief-line flex gap-2"
                            style={{ animationDelay: `${idx * 80}ms` }}
                          >
                            <span className="text-[#0F4C81] dark:text-[#60A5FA] font-bold">•</span>
                            <div>{renderFormattedText(bullet)}</div>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-4 pt-3 border-t border-[#E2E6EC] dark:border-[#1E293B]">
                        <button
                          type="button"
                          className="button-secondary compact text-[0.75rem] px-3 py-1.5 cursor-pointer"
                          onClick={() => {
                            const summary = sanitizeText((briefing.briefing_bullets || []).join('\n\n'));
                            setNote(summary);
                            setVisibility('counselor_only');
                          }}
                        >
                          Insert into Note
                        </button>
                      </div>
                    </section>
                  )}

                  {/* Middle 2-Column Split */}
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                    {/* Left: Current Direction + Enrolled Electives + Risk Flags + Reports */}
                    <section className="rounded-[10px] border border-[#E2E6EC] dark:border-[#1E293B] bg-white dark:bg-[#111722] p-5 space-y-5 shadow-[0_1px_3px_rgba(11,31,51,0.04)]">
                      <div>
                        <h3 className="text-[0.9375rem] font-semibold text-[#0B1F33] dark:text-[#F1F5F9] mb-3">
                          Current direction
                        </h3>
                        <div className="space-y-3">
                          {overview.prediction?.top_paths?.slice(0, 3).map((item, idx) => {
                            const pct = Math.round(item.probability * 100);
                            return (
                              <div key={item.career_id}>
                                <div className="flex justify-between text-[0.8125rem] mb-1">
                                  <span className="font-medium text-[#0B1F33] dark:text-[#F1F5F9]">
                                    {formatCareerLabel(item.career_id)}
                                  </span>
                                  <strong className="tabular-nums text-[#0B1F33] dark:text-[#F1F5F9]">
                                    {pct}%
                                  </strong>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-[#E2E6EC] dark:bg-[#1E293B] overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      idx === 0 ? 'bg-[#4CB034]' : 'bg-[#0F4C81] dark:bg-[#2563EB]'
                                    }`}
                                    style={{
                                      width: directionBarsReady ? `${Math.max(3, pct)}%` : '0%',
                                      transition: 'width 550ms cubic-bezier(0.22, 1, 0.36, 1)',
                                    }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                          {!overview.prediction?.top_paths?.length && (
                            <p className="text-[0.8125rem] text-[#829AB1] dark:text-[#64748B]">
                              No career prediction generated yet.
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="pt-4 border-t border-[#E2E6EC] dark:border-[#1E293B]">
                        <h3 className="text-[0.9375rem] font-semibold text-[#0B1F33] dark:text-[#F1F5F9] mb-2">
                          Enrolled electives ({overview.enrollments?.length ?? 0})
                        </h3>
                        {overview.enrollments?.length ? (
                          <div className="space-y-1.5">
                            {overview.enrollments.map((enr) => (
                              <div
                                key={enr.id || enr._id || enr.course_code}
                                className="flex items-center justify-between rounded-[6px] border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] px-3 py-2 text-[0.8125rem]"
                              >
                                <span>
                                  <strong className="font-semibold">{enr.course_code}</strong> · {enr.course_title}
                                </span>
                                <span className="text-[#338221] dark:text-[#4CB034] font-semibold text-[0.75rem] tabular-nums">
                                  Enrolled ({enr.credit_hours || 3} CH)
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[0.8125rem] text-[#829AB1] dark:text-[#64748B]">
                            No enrolled electives recorded yet.
                          </p>
                        )}
                      </div>

                      {alignment?.courses && alignment.courses.length > 0 && (
                        <div className="pt-4 border-t border-[#E2E6EC] dark:border-[#1E293B]">
                          <h3 className="text-[0.9375rem] font-semibold text-[#0B1F33] dark:text-[#F1F5F9] mb-2">
                            Enrollment alignment
                          </h3>
                          <div className="space-y-1.5">
                            {alignment.courses.map((course) => (
                              <div
                                key={course.course_code}
                                className="flex justify-between text-[0.8125rem]"
                              >
                                <span className="text-[#52606D] dark:text-[#94A3B8]">
                                  {course.course_title}
                                </span>
                                <strong className="text-[#0B1F33] dark:text-[#F1F5F9]">
                                  {course.label}
                                </strong>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="pt-4 border-t border-[#E2E6EC] dark:border-[#1E293B]">
                        <h3 className="text-[0.9375rem] font-semibold text-[#0B1F33] dark:text-[#F1F5F9] mb-2">
                          Risk flags
                        </h3>
                        {overview.risk_flags?.length ? (
                          <div className="space-y-1.5 mb-2.5">
                            {overview.risk_flags.map((flag) => (
                              <div
                                className="flex items-center justify-between gap-2 rounded-[6px] border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] px-2.5 py-1.5 text-[0.8125rem]"
                                key={flag.id}
                              >
                                <span className="text-[#0B1F33] dark:text-[#E2E8F0] font-medium">
                                  {flag.types.join(', ').replaceAll('_', ' ')}
                                </span>
                                <div className="flex items-center gap-2 shrink-0">
                                  <strong className="uppercase text-[0.7rem] text-[#D97706] dark:text-[#FBBF24]">
                                    {flag.severity}
                                  </strong>
                                  <button
                                    type="button"
                                    onClick={() => void resolveFlag(flag.id)}
                                    className="rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[0.7rem] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                                    title="Mark this risk flag as resolved"
                                  >
                                    Resolve
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[0.8rem] text-[#829AB1] dark:text-[#94A3B8] mb-2">
                            No active risk flags.
                          </p>
                        )}
                        <div className="flex flex-wrap gap-2 mt-2">
                          {(() => {
                            const openTypes = new Set(overview.risk_flags?.flatMap((f) => f.types) ?? []);
                            const hasSkillGap = openTypes.has('high_skill_gap');
                            const hasStale = openTypes.has('stale_profile');
                            return (
                              <>
                                <button
                                  type="button"
                                  className="button-secondary compact text-[0.75rem] px-2.5 py-1.5 cursor-pointer"
                                  onClick={() => void setFlag('high_skill_gap')}
                                >
                                  {hasSkillGap ? 'Skill gap flagged ✓' : 'Flag skill gap'}
                                </button>
                                <button
                                  type="button"
                                  className="button-secondary compact text-[0.75rem] px-2.5 py-1.5 cursor-pointer"
                                  onClick={() => void setFlag('stale_profile')}
                                >
                                  {hasStale ? 'Stale profile flagged ✓' : 'Flag stale profile'}
                                </button>
                              </>
                            );
                          })()}
                        </div>
                      </div>
                    </section>

                    {/* Right: Recommendations */}
                    <section className="rounded-[10px] border border-[#E2E6EC] dark:border-[#1E293B] bg-white dark:bg-[#111722] p-5 shadow-[0_1px_3px_rgba(11,31,51,0.04)]">
                      <h3 className="text-[0.9375rem] font-semibold text-[#0B1F33] dark:text-[#F1F5F9] mb-3">
                        Recommendations
                      </h3>
                      <div className="space-y-2.5">
                        {[...(overview.recommendations?.items ?? [])]
                          .sort((a, b) => {
                            const aRej = overrideStates[a.course_id] === 'rejected' ? 1 : 0;
                            const bRej = overrideStates[b.course_id] === 'rejected' ? 1 : 0;
                            return aRej - bRej;
                          })
                          .map((item) => {
                            const state = overrideStates[item.course_id];
                            return (
                              <div
                                key={item.course_id}
                                className={`flex items-center justify-between gap-3 rounded-[8px] border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] px-3.5 py-2.5 transition-all duration-200 ${
                                  state === 'rejected' ? 'opacity-55' : ''
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <strong
                                      className={`text-[0.875rem] font-semibold text-[#0B1F33] dark:text-[#F1F5F9] truncate ${
                                        state === 'rejected' ? 'line-through' : ''
                                      }`}
                                    >
                                      {item.title}
                                    </strong>
                                    {state === 'approved' && (
                                      <span className="cn-chip-pop rounded-full bg-[#4CB034]/15 text-[#338221] dark:text-[#4CB034] px-2 py-0.5 text-[0.6875rem] font-semibold">
                                        Approved by Advisor
                                      </span>
                                    )}
                                    {state === 'rejected' && (
                                      <span className="rounded-full bg-[#DC2626]/12 text-[#DC2626] px-2 py-0.5 text-[0.6875rem] font-semibold">
                                        Dismissed
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[0.75rem] text-[#52606D] dark:text-[#94A3B8] tabular-nums">
                                    {Math.round(item.score * 100)} relevance
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    aria-label={`Approve ${item.title}`}
                                    title="Approve"
                                    onClick={() => void override(item, 'approve')}
                                    className={`h-8 w-8 rounded-[6px] border flex items-center justify-center transition-all duration-150 active:scale-95 cursor-pointer ${
                                      state === 'approved'
                                        ? 'bg-[#4CB034] border-[#4CB034] text-white'
                                        : 'bg-white dark:bg-[#111722] border-[#E2E6EC] dark:border-[#1E293B] text-[#4CB034] hover:bg-[#4CB034]/10'
                                    }`}
                                  >
                                    <Check size={15} />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Reject ${item.title}`}
                                    title="Reject"
                                    onClick={() => void override(item, 'reject')}
                                    className={`h-8 w-8 rounded-[6px] border flex items-center justify-center transition-all duration-150 active:scale-95 cursor-pointer ${
                                      state === 'rejected'
                                        ? 'bg-[#DC2626] border-[#DC2626] text-white'
                                        : 'bg-white dark:bg-[#111722] border-[#E2E6EC] dark:border-[#1E293B] text-[#DC2626] hover:bg-[#DC2626]/10'
                                    }`}
                                  >
                                    <X size={15} />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        {!overview.recommendations?.items?.length && (
                          <p className="text-[0.8125rem] text-[#829AB1] dark:text-[#64748B]">
                            No course recommendations generated yet for this student.
                          </p>
                        )}
                      </div>
                    </section>
                  </div>

                  {/* Bottom Advising & Action Notes Workspace */}
                  <section
                    className={`rounded-[10px] border border-[#E2E6EC] dark:border-[#1E293B] border-l-[3px] bg-white dark:bg-[#111722] p-5 shadow-[0_1px_3px_rgba(11,31,51,0.04)] transition-colors duration-200 ${
                      visibility === 'shared'
                        ? 'border-l-[#4CB034]'
                        : 'border-l-[#0F4C81] dark:border-l-[#2563EB]'
                    }`}
                  >
                    <h3 className="text-[1rem] font-semibold text-[#0B1F33] dark:text-[#F1F5F9] mb-3">
                      Session notes &amp; action items for {overview.student.full_name}
                    </h3>

                    <label className="block text-[0.8125rem] font-medium text-[#52606D] dark:text-[#94A3B8] mb-2">
                      Add a note
                      <textarea
                        aria-label="Add a note"
                        rows={3}
                        value={note}
                        onChange={(event) => setNote(event.target.value)}
                        placeholder="Type notes, feedback, or guidance here…"
                        className="mt-1.5 w-full p-3 text-[0.875rem]"
                      />
                    </label>

                    {/* Action items builder */}
                    <div className="rounded-[8px] border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] p-3 mt-3">
                      <div className="flex items-center gap-1.5 mb-2 text-[0.8125rem] font-semibold text-[#0B1F33] dark:text-[#F1F5F9]">
                        <ListTodo size={14} className="text-[#0F4C81] dark:text-[#60A5FA]" />
                        Assign Action Items (Visible to Student)
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="e.g. Retake Python MCQ before Friday…"
                          value={newActionText}
                          onChange={(e) => setNewActionText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddActionItem();
                            }
                          }}
                          className="flex-1 h-[36px] px-3 text-[0.8125rem]"
                        />
                        <button
                          type="button"
                          className="button-secondary compact px-3 text-[0.8125rem] cursor-pointer"
                          onClick={handleAddActionItem}
                        >
                          + Add
                        </button>
                      </div>
                      {actionItems.length > 0 && (
                        <div className="space-y-1.5 mt-2.5">
                          {actionItems.map((act) => (
                            <div
                              key={act.id}
                              className="cn-chip-pop flex items-center justify-between rounded-[6px] border border-[#E2E6EC] dark:border-[#1E293B] bg-white dark:bg-[#111722] px-3 py-1.5 text-[0.8125rem]"
                            >
                              <span>• {act.task}</span>
                              <button
                                type="button"
                                onClick={() => removeActionItem(act.id)}
                                className="text-[#829AB1] hover:text-[#DC2626] border-0 bg-transparent cursor-pointer"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2.5">
                      <select
                        value={visibility}
                        onChange={(event) =>
                          setVisibility(event.target.value as 'counselor_only' | 'shared')
                        }
                        className="h-[38px] px-3 text-[0.8125rem]"
                      >
                        <option value="counselor_only">Counselor only (Private)</option>
                        <option value="shared">Shared with student</option>
                      </select>
                      <select
                        value={selectedTag}
                        onChange={(event) => setSelectedTag(event.target.value)}
                        className="h-[38px] px-3 text-[0.8125rem]"
                      >
                        <option value=""># Tag (Optional)</option>
                        <option value="career_guidance"># Career Guidance</option>
                        <option value="at_risk"># At Risk</option>
                        <option value="elective_approval"># Elective Approval</option>
                        <option value="graduation_prep"># Graduation Prep</option>
                      </select>
                      <button
                        type="button"
                        className="button-primary compact px-4 h-[38px] text-[0.8125rem] font-semibold cursor-pointer"
                        onClick={() => void addNote()}
                        disabled={!note.trim()}
                      >
                        Save note
                      </button>
                    </div>

                    {/* Formatted Advising Timeline */}
                    <div className="mt-5 space-y-3">
                      {overview.notes?.map((item) => {
                        const isShared = item.visibility === 'shared';
                        const isNew = newlySavedNoteId === item.id;
                        return (
                          <article
                            key={item.id}
                            className={`rounded-[8px] border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] p-4 border-l-[3px] ${
                              isShared
                                ? 'border-l-[#4CB034]'
                                : 'border-l-[#829AB1] dark:border-l-[#64748B]'
                            } ${isNew ? 'admin-row-insert' : ''}`}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <span
                                className={`text-[0.75rem] font-semibold ${
                                  isShared
                                    ? 'text-[#338221] dark:text-[#4CB034]'
                                    : 'text-[#52606D] dark:text-[#94A3B8]'
                                }`}
                              >
                                {isShared ? 'Shared with student' : 'Counselor only (Private)'}
                              </span>
                              <span className="text-[0.72rem] text-[#829AB1] dark:text-[#64748B] tabular-nums">
                                {new Date(item.created_at).toLocaleDateString()}
                              </span>
                            </div>

                            <p className="m-0 text-[0.875rem] leading-relaxed text-[#0B1F33] dark:text-[#F1F5F9] whitespace-pre-line">
                              {renderFormattedText(item.body)}
                            </p>

                            {item.action_items && item.action_items.length > 0 && (
                              <div className="mt-3 pt-2.5 border-t border-[#E2E6EC] dark:border-[#1E293B] space-y-1.5">
                                <strong className="block text-[0.75rem] text-[#52606D] dark:text-[#94A3B8]">
                                  Action Checklist:
                                </strong>
                                {item.action_items.map((act) => (
                                  <label
                                    key={act.id}
                                    className="flex items-center gap-2 text-[0.8125rem] cursor-pointer"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={!!act.completed}
                                      onChange={() =>
                                        void toggleNoteAction(item.id, act.id, !!act.completed)
                                      }
                                    />
                                    <span
                                      className={
                                        act.completed
                                          ? 'line-through text-[#829AB1] dark:text-[#64748B]'
                                          : 'text-[#0B1F33] dark:text-[#F1F5F9]'
                                      }
                                    >
                                      {act.task}
                                    </span>
                                  </label>
                                ))}
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  </section>
                </>
              ) : (
                <div className="rounded-[10px] border border-[#E2E6EC] dark:border-[#1E293B] bg-white dark:bg-[#111722] p-10 text-center">
                  <strong className="block text-[0.9375rem] text-[#0B1F33] dark:text-[#F1F5F9]">
                    Select an assigned student
                  </strong>
                  <span className="text-[0.8125rem] text-[#52606D] dark:text-[#94A3B8]">
                    Student records are limited to your assignment scope.
                  </span>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* VIEW 2: SESSIONS & SCHEDULE */}
      {section === 'schedule' && (
        <div className="space-y-5">
          <div className="page-heading flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1>Sessions &amp; Schedule</h1>
              <p className="mt-1 text-[0.875rem] text-[#52606D] dark:text-[#94A3B8]">
                1:1 advising appointments and student meeting requests.
              </p>
            </div>
            <button
              type="button"
              className="button-primary compact inline-flex items-center gap-1.5 px-3.5 py-2 text-[0.8125rem] font-semibold cursor-pointer"
              onClick={() => setShowMeetingModal(true)}
            >
              <Plus size={15} /> Schedule Session
            </button>
          </div>

          <section className="rounded-[10px] border border-[#E2E6EC] dark:border-[#1E293B] bg-white dark:bg-[#111722] p-5 shadow-[0_1px_3px_rgba(11,31,51,0.04)]">
            <h2 className="text-[1rem] font-semibold text-[#0B1F33] dark:text-[#F1F5F9] mb-4">
              {overview ? `Sessions with ${overview.student.full_name}` : 'Scheduled Sessions'} ({meetings.length})
            </h2>
            {meetings.length === 0 ? (
              <p className="text-[0.875rem] text-[#829AB1] dark:text-[#64748B]">
                No sessions scheduled with the selected student yet.
              </p>
            ) : (
              <div className="space-y-3">
                {meetings.map((m) => {
                  const mId = m.id || m._id || '';
                  return (
                    <div
                      key={mId}
                      className="rounded-[8px] border border-[#E2E6EC] dark:border-[#1E293B] bg-[#FAF9F6] dark:bg-[#0B0F17] p-4 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <strong className="text-[0.9375rem] text-[#0B1F33] dark:text-[#F1F5F9]">
                            {m.title}
                          </strong>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold uppercase ${
                              m.status === 'scheduled'
                                ? 'bg-[#0F4C81]/12 text-[#0F4C81] dark:text-[#60A5FA]'
                                : m.status === 'completed'
                                ? 'bg-[#4CB034]/15 text-[#338221] dark:text-[#4CB034]'
                                : 'bg-[#DC2626]/12 text-[#DC2626]'
                            }`}
                          >
                            {m.status}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-4 text-[0.8125rem] text-[#52606D] dark:text-[#94A3B8] tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Clock size={13} />{' '}
                            {new Date(m.scheduled_at).toLocaleString([], {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}{' '}
                            ({m.duration_min}m)
                          </span>
                          <span className="inline-flex items-center gap-1">
                            {m.meeting_type === 'virtual' ? <Video size={13} /> : <MapPin size={13} />}{' '}
                            {m.location_or_url}
                          </span>
                        </div>
                      </div>
                      {m.status === 'scheduled' && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className="button-secondary compact inline-flex items-center gap-1 px-3 py-1.5 text-[0.75rem] cursor-pointer"
                            onClick={() => void updateMeetingStatus(mId, 'completed')}
                          >
                            <Check size={12} /> Mark completed
                          </button>
                          <button
                            type="button"
                            className="button-secondary compact px-3 py-1.5 text-[0.75rem] text-[#DC2626] cursor-pointer"
                            onClick={() => void updateMeetingStatus(mId, 'cancelled')}
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                      {m.status === 'completed' && (
                        <button
                          type="button"
                          disabled={extractingId === mId}
                          onClick={() => void extractSessionActions(mId)}
                          className="button-primary compact inline-flex items-center gap-1.5 px-3 py-1.5 text-[0.75rem] font-semibold cursor-pointer"
                        >
                          <ListTodo size={13} />
                          {extractingId === mId ? 'Extracting…' : 'Extract Action Items'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* VIEW 3: COHORT ANALYTICS (Batch At-Risk Screening) */}
      {section === 'analytics' && (() => {
        const sourceRows = cohortRows.length > 0
          ? cohortRows
          : students.map((s) => ({
              id: s.id,
              full_name: s.full_name,
              batch: s.batch,
              department: s.department,
              cgpa: null as number | null,
              current_semester: undefined as number | undefined,
              gap_coverage_pct: 0,
              alignment_score: 0,
              risk_flags_count: 0,
              at_risk: false,
              at_risk_reasons: [] as string[],
            }));

        const filteredRows = sourceRows.filter((r) => {
          if (riskFilter === 'at_risk') return r.at_risk;
          if (riskFilter === 'low_cgpa') return r.cgpa !== null && r.cgpa < 2.5;
          if (riskFilter === 'low_gap') return r.gap_coverage_pct < 30;
          if (riskFilter === 'misaligned') return r.at_risk_reasons.includes('Misaligned Enrollments');
          return true;
        });

        const atRiskTotal = sourceRows.filter((r) => r.at_risk).length;

        return (
          <div className="space-y-5">
            <div className="page-heading">
              <h1>Cohort Analytics</h1>
              <p className="mt-1 text-[0.875rem] text-[#52606D] dark:text-[#94A3B8]">
                Batch at-risk screening across CGPA, skill-gap coverage, and enrollment alignment.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-[10px] border border-[#E2E6EC] dark:border-[#1E293B] bg-white dark:bg-[#111722] p-5">
                <span className="text-[0.75rem] font-semibold uppercase tracking-wider text-[#829AB1] dark:text-[#64748B]">
                  Assigned Students
                </span>
                <strong className="block mt-1 text-[1.75rem] font-bold text-[#0B1F33] dark:text-[#F1F5F9] tabular-nums">
                  {sourceRows.length}
                </strong>
              </div>
              <div className="rounded-[10px] border border-[#E2E6EC] dark:border-[#1E293B] bg-white dark:bg-[#111722] p-5">
                <span className="text-[0.75rem] font-semibold uppercase tracking-wider text-[#829AB1] dark:text-[#64748B]">
                  Flagged At-Risk
                </span>
                <strong className="block mt-1 text-[1.75rem] font-bold text-[#D97706] tabular-nums">
                  {atRiskTotal}
                </strong>
              </div>
              <div className="rounded-[10px] border border-[#E2E6EC] dark:border-[#1E293B] bg-white dark:bg-[#111722] p-5">
                <span className="text-[0.75rem] font-semibold uppercase tracking-wider text-[#829AB1] dark:text-[#64748B]">
                  Active Student Gap Coverage
                </span>
                <strong className="block mt-1 text-[1.75rem] font-bold text-[#0B1F33] dark:text-[#F1F5F9] tabular-nums">
                  {Math.round(overview?.gap?.coverage_pct ?? 0)}%
                </strong>
              </div>
            </div>

            <section className="rounded-[10px] border border-[#E2E6EC] dark:border-[#1E293B] bg-white dark:bg-[#111722] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h2 className="text-[1rem] font-semibold text-[#0B1F33] dark:text-[#F1F5F9] m-0">
                  At-Risk Triage Table ({filteredRows.length})
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { key: 'all', label: 'All Students' },
                    { key: 'at_risk', label: 'At-Risk Only' },
                    { key: 'low_cgpa', label: 'CGPA < 2.50' },
                    { key: 'low_gap', label: 'Gap < 30%' },
                    { key: 'misaligned', label: 'Misaligned' },
                  ].map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setRiskFilter(f.key as typeof riskFilter)}
                      className={`px-3 py-1 rounded-[6px] text-[0.75rem] font-semibold border transition-colors cursor-pointer ${
                        riskFilter === f.key
                          ? 'bg-[#0F4C81] dark:bg-[#2563EB] border-[#0F4C81] dark:border-[#2563EB] text-white'
                          : 'bg-[#FAF9F6] dark:bg-[#0B0F17] border-[#E2E6EC] dark:border-[#1E293B] text-[#52606D] dark:text-[#94A3B8]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[0.875rem]">
                  <thead>
                    <tr className="border-b border-[#E2E6EC] dark:border-[#1E293B] text-[0.75rem] uppercase text-[#829AB1] dark:text-[#64748B]">
                      <th className="py-2.5 pr-4">Student</th>
                      <th className="py-2.5 pr-4">Batch / Dept</th>
                      <th className="py-2.5 pr-4">CGPA</th>
                      <th className="py-2.5 pr-4">Gap Coverage</th>
                      <th className="py-2.5 pr-4">Alignment</th>
                      <th className="py-2.5 pr-4">Risk Signals</th>
                      <th className="py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.map((r) => (
                      <tr
                        key={r.id}
                        className="border-b border-[#E2E6EC] dark:border-[#1E293B] last:border-0"
                      >
                        <td className="py-2.5 pr-4 font-semibold text-[#0B1F33] dark:text-[#F1F5F9]">
                          {r.full_name}
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums text-[#52606D] dark:text-[#94A3B8]">
                          {r.batch || '—'} · {r.department || '—'}
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums font-mono">
                          <span className={r.cgpa !== null && r.cgpa < 2.5 ? 'text-[#D97706] font-bold' : ''}>
                            {r.cgpa !== null ? r.cgpa.toFixed(2) : '—'}
                          </span>
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums">
                          {Math.round(r.gap_coverage_pct)}%
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums">
                          {Math.round(r.alignment_score)}%
                        </td>
                        <td className="py-2.5 pr-4">
                          {r.at_risk_reasons.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {r.at_risk_reasons.map((reason) => (
                                <span
                                  key={reason}
                                  className="rounded px-1.5 py-0.5 text-[0.6875rem] font-semibold bg-[#DC2626]/12 text-[#DC2626] dark:bg-[#EF4444]/20 dark:text-[#F87171]"
                                >
                                  {reason}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="rounded px-1.5 py-0.5 text-[0.6875rem] font-semibold bg-[#4CB034]/12 text-[#338221] dark:text-[#4CB034]">
                              On Track
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelected(r.id);
                              setSection('support');
                            }}
                            className="text-[0.8125rem] font-semibold text-[#0F4C81] dark:text-[#60A5FA] hover:underline border-0 bg-transparent cursor-pointer"
                          >
                            Open Dossier
                          </button>
                        </td>
                      </tr>
                    ))}
                    {filteredRows.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-[#829AB1] dark:text-[#64748B]">
                          No students match this risk filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        );
      })()}

      {/* Slide-Over Drawer: Schedule Meeting */}
      {showMeetingModal && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0B1F33]/40 dark:bg-black/55 backdrop-blur-[1px]"
          onClick={() => setShowMeetingModal(false)}
        >
          <div
            className="cn-drawer-in w-full max-w-[380px] h-full border-l border-[#E2E6EC] dark:border-[#1E293B] bg-white dark:bg-[#111722] p-6 shadow-2xl overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-[1.125rem] font-bold text-[#0B1F33] dark:text-[#F1F5F9] m-0">
                Schedule Advising Session
              </h2>
              <button
                type="button"
                onClick={() => setShowMeetingModal(false)}
                className="border-0 bg-transparent text-[#52606D] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[0.8125rem] font-medium text-[#52606D] dark:text-[#94A3B8] mb-1">
                  Session Title
                </label>
                <input
                  type="text"
                  value={meetingTitle}
                  onChange={(e) => setMeetingTitle(e.target.value)}
                  className="w-full h-[40px] px-3 text-[0.875rem]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[0.8125rem] font-medium text-[#52606D] dark:text-[#94A3B8] mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={meetingDate}
                    onChange={(e) => setMeetingDate(e.target.value)}
                    className="w-full h-[40px] px-3 text-[0.875rem]"
                  />
                </div>
                <div>
                  <label className="block text-[0.8125rem] font-medium text-[#52606D] dark:text-[#94A3B8] mb-1">
                    Time
                  </label>
                  <input
                    type="time"
                    value={meetingTime}
                    onChange={(e) => setMeetingTime(e.target.value)}
                    className="w-full h-[40px] px-3 text-[0.875rem]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[0.8125rem] font-medium text-[#52606D] dark:text-[#94A3B8] mb-1">
                    Mode
                  </label>
                  <select
                    value={meetingType}
                    onChange={(e) => setMeetingType(e.target.value as 'in_person' | 'virtual')}
                    className="w-full h-[40px] px-3 text-[0.875rem]"
                  >
                    <option value="in_person">In-Person Office</option>
                    <option value="virtual">Virtual Meeting Link</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[0.8125rem] font-medium text-[#52606D] dark:text-[#94A3B8] mb-1">
                    Duration
                  </label>
                  <select
                    value={meetingDuration}
                    onChange={(e) => setMeetingDuration(Number(e.target.value))}
                    className="w-full h-[40px] px-3 text-[0.875rem]"
                  >
                    <option value={15}>15 mins</option>
                    <option value={30}>30 mins</option>
                    <option value={45}>45 mins</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[0.8125rem] font-medium text-[#52606D] dark:text-[#94A3B8] mb-1">
                  {meetingType === 'virtual' ? 'Meeting Link' : 'Room Location'}
                </label>
                <input
                  type="text"
                  value={meetingLocation}
                  onChange={(e) => setMeetingLocation(e.target.value)}
                  className="w-full h-[40px] px-3 text-[0.875rem]"
                />
              </div>

              <div>
                <label className="block text-[0.8125rem] font-medium text-[#52606D] dark:text-[#94A3B8] mb-1">
                  Agenda (Optional)
                </label>
                <textarea
                  rows={2}
                  value={meetingAgenda}
                  onChange={(e) => setMeetingAgenda(e.target.value)}
                  placeholder="Topics to cover during session…"
                  className="w-full p-2.5 text-[0.875rem]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  className="button-secondary px-4 py-2 text-[0.875rem] cursor-pointer"
                  onClick={() => setShowMeetingModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="button-primary px-4 py-2 text-[0.875rem] font-semibold cursor-pointer"
                  onClick={() => void scheduleMeeting()}
                >
                  Confirm Booking
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </CounselorShell>
  );
}
