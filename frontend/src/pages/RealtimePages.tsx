import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Bell, CalendarDays, MessageCircle, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client';
import { useAuthStore } from '../store/authStore';
import { BrandLogo } from '../components/BrandLogo';

type LiveEvent = { type: string; data: Record<string, unknown> };

function useLiveEvent() {
  const [event, setEvent] = useState<LiveEvent | null>(null);
  useEffect(() => {
    let socket: WebSocket | null = null;
    let stopped = false;
    let retryTimer = 0;
    let heartbeat = 0;
    let delay = 500;
    async function connect() {
      if (stopped) return;
      try {
        const { data } = await api.post('/ws/ticket');
        const wsUrl = import.meta.env.VITE_WS_URL || 'ws://127.0.0.1:8000/api/v1/ws';
        socket = new WebSocket(`${wsUrl}?ticket=${encodeURIComponent(data.ticket)}`);
        socket.onopen = () => {
          delay = 500;
          heartbeat = window.setInterval(() => socket?.readyState === WebSocket.OPEN && socket.send('ping'), 25000);
        };
        socket.onmessage = (message) => {
          try { setEvent(JSON.parse(message.data)); } catch { /* Ignore malformed push payloads. */ }
        };
        socket.onclose = () => {
          window.clearInterval(heartbeat);
          if (!stopped) {
            retryTimer = window.setTimeout(() => { void connect(); }, delay);
            delay = Math.min(10000, delay * 2);
          }
        };
        socket.onerror = () => socket?.close();
      } catch {
        if (!stopped) {
          retryTimer = window.setTimeout(() => { void connect(); }, delay);
          delay = Math.min(10000, delay * 2);
        }
      }
    }
    void connect();
    return () => {
      stopped = true;
      window.clearTimeout(retryTimer);
      window.clearInterval(heartbeat);
      socket?.close();
    };
  }, []);
  return event;
}

export function NotificationPage() {
  const user = useAuthStore((state) => state.user);
  const [items, setItems] = useState<{ id: string; title: string; body: string; type: string; read_at?: string }[]>([]);
  const [error, setError] = useState('');
  const live = useLiveEvent();
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (live?.type === 'notification') void load();
  }, [live]);
  if (!user) return <Navigate to="/login" replace />;

  async function load() {
    try { const { data } = await api.get('/notifications?page=1&page_size=100'); setItems(data.items ?? []); }
    catch { setError('Notifications are unavailable.'); }
  }

  async function markRead(id: string) {
    try {
      await api.post(`/notifications/${id}/read`);
      setItems((current) => current.map((item) => item.id === id ? { ...item, read_at: new Date().toISOString() } : item));
    } catch { toast.error('Notification could not be marked read.'); }
  }

  async function markAllRead() {
    try { await api.post('/notifications/read-all'); await load(); }
    catch { toast.error('Notifications could not be marked read.'); }
  }

  return <main className="realtime-shell"><header className="realtime-header"><a className="brand-lockup" href="/dashboard"><BrandLogo variant="full" size="md" /></a><nav><a href="/messages">Messages</a><a href="/meetings">Meetings</a></nav></header><section className="realtime-content"><div className="page-heading"><div><p className="eyebrow">INBOX</p><h1>Notifications</h1></div><button className="button-secondary" onClick={() => void markAllRead()}>Mark all read</button></div>{error && <p className="quality-banner warning-banner">{error}</p>}<div className="notification-list">{items.map((item) => <article key={item.id} className={`notification-row ${item.read_at ? 'read' : 'unread'}`}><div className="notification-symbol"><Bell size={16} /></div><div><strong>{item.title}</strong><p>{item.body}</p><span>{item.type.replaceAll('_', ' ')}</span></div>{!item.read_at && <button className="button-secondary compact" onClick={() => void markRead(item.id)}>Mark read</button>}</article>)}{!items.length && !error && <div className="market-empty"><strong>All caught up</strong><span>New updates will appear here.</span></div>}</div></section><footer className="global-footer">NexCareer provides guidance; it does not guarantee job placement or replace human counselors.</footer></main>;
}

type Conversation = { id: string; participant_ids: string[]; last_message_at?: string; unread_counts?: Record<string, number> };
type Message = { id: string; sender_id: string; body: string; created_at: string };

export function MessagesPage() {
  const user = useAuthStore((state) => state.user);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const live = useLiveEvent();
  useEffect(() => { void loadConversations(); }, []);
  useEffect(() => { if (selected) void loadMessages(selected); }, [selected, live]);
  if (!user) return <Navigate to="/login" replace />;

  async function loadConversations() {
    try { const { data } = await api.get('/conversations'); setConversations(data.items ?? []); if (data.items?.[0]) setSelected(data.items[0].id); }
    catch { setError('Conversations are unavailable.'); }
  }
  async function loadMessages(id: string) {
    try { const { data } = await api.get(`/conversations/${id}/messages`); setMessages((data.items ?? []).reverse()); }
    catch { setError('Messages could not be loaded.'); }
  }
  async function send() {
    if (!selected || !body.trim()) return;
    try {
      const { data } = await api.post(`/conversations/${selected}/messages`, { body });
      setMessages((current) => [...current, data]);
      setBody(''); setError('');
    } catch { setError('Message could not be sent. Confirm you are assigned to this conversation.'); }
  }
  async function markRead() {
    if (selected) await api.post(`/conversations/${selected}/read`).catch(() => undefined);
  }

  return <main className="realtime-shell"><header className="realtime-header"><a className="brand-lockup" href="/dashboard"><span className="brand-mark">N</span><span>NexCareer</span></a><nav><a href="/notifications">Notifications</a><a href="/meetings">Meetings</a></nav></header><section className="realtime-content"><div className="page-heading"><div><p className="eyebrow">DIRECT SUPPORT</p><h1>Messages</h1></div><button className="button-secondary" onClick={() => void markRead()}>Mark conversation read</button></div>{error && <p className="quality-banner warning-banner">{error}</p>}<div className="messaging-layout"><aside className="conversation-list">{conversations.map((conversation) => <button key={conversation.id} className={selected === conversation.id ? 'selected' : ''} onClick={() => setSelected(conversation.id)}><MessageCircle size={15} /><span>{conversation.participant_ids.find((id) => id !== user.id) ?? 'Conversation'}</span><small>{conversation.unread_counts?.[user.id] ?? 0}</small></button>)}{!conversations.length && <p className="section-empty">A counselor conversation appears after assignment.</p>}</aside><section className="message-thread"><div className="message-history">{messages.map((message) => <article className={message.sender_id === user.id ? 'own-message' : ''} key={message.id}><p>{message.body}</p><time>{new Date(message.created_at).toLocaleString()}</time></article>)}{selected && !messages.length && <p className="section-empty">No messages yet.</p>}</div><form className="message-compose" onSubmit={(event) => { event.preventDefault(); void send(); }}><textarea aria-label="Message" rows={2} maxLength={4000} value={body} onChange={(event) => setBody(event.target.value)} placeholder="Write a message" /><button className="button-primary" disabled={!body.trim()} aria-label="Send message"><Send size={16} /></button></form></section></div></section><footer className="global-footer">NexCareer provides guidance; it does not guarantee job placement or replace human counselors.</footer></main>;
}

export function MeetingsPage() {
  const user = useAuthStore((state) => state.user);
  const [meetings, setMeetings] = useState<Record<string, unknown>[]>([]);
  const [availability, setAvailability] = useState({ weekday: 0, start_time: '09:00', end_time: '12:00', slot_minutes: 30 });
  const [error, setError] = useState('');
  const live = useLiveEvent();
  useEffect(() => { void load(); }, [live]);
  if (!user) return <Navigate to="/login" replace />;

  async function load() {
    try { const { data } = await api.get('/meetings'); setMeetings(data.items ?? []); }
    catch { setError('Meetings are unavailable.'); }
  }
  async function saveAvailability() {
    try {
      await api.put('/counselor/availability', [{ ...availability, exceptions: [] }]);
      toast.success('Availability saved.');
    } catch { setError('Availability could not be saved.'); }
  }
  async function action(id: string, name: string) {
    try { await api.post(`/meetings/${id}/${name}`, { note: '' }); await load(); }
    catch { setError('Meeting could not be updated.'); }
  }
  async function calendar(id: string) {
    try {
      const { data } = await api.get(`/meetings/${id}/calendar.ics`, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = `meeting-${id}.ics`; anchor.click(); URL.revokeObjectURL(url);
    } catch { setError('Calendar file could not be downloaded.'); }
  }
  return <main className="realtime-shell"><header className="realtime-header"><a className="brand-lockup" href="/dashboard"><span className="brand-mark">N</span><span>NexCareer</span></a><nav><a href="/messages">Messages</a><a href="/notifications">Notifications</a></nav></header><section className="realtime-content"><div className="page-heading"><div><p className="eyebrow">SCHEDULE</p><h1>Meetings</h1></div></div>{error && <p className="quality-banner warning-banner">{error}</p>}{user.role === 'counselor' && <section className="student-section availability-editor"><h2>Weekly availability</h2><div className="availability-fields"><label>Day<select value={availability.weekday} onChange={(event) => setAvailability({ ...availability, weekday: Number(event.target.value) })}>{['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day, index) => <option value={index} key={day}>{day}</option>)}</select></label><label>From<input type="time" value={availability.start_time} onChange={(event) => setAvailability({ ...availability, start_time: event.target.value })} /></label><label>Until<input type="time" value={availability.end_time} onChange={(event) => setAvailability({ ...availability, end_time: event.target.value })} /></label><label>Slot minutes<input type="number" min="15" max="180" step="15" value={availability.slot_minutes} onChange={(event) => setAvailability({ ...availability, slot_minutes: Number(event.target.value) })} /></label><button className="button-primary" onClick={() => void saveAvailability()}>Save availability</button></div></section>}<div className="meeting-list">{meetings.map((meeting) => <article className="meeting-row" key={String(meeting.id)}><div><strong>{String(meeting.title ?? 'Meeting')}</strong><span>{new Date(String(meeting.start_at)).toLocaleString()} · {String(meeting.status)}</span><p>{String(meeting.agenda ?? '')}</p></div>{meeting.status === 'requested' && user.role === 'counselor' && <button className="button-primary compact" onClick={() => void action(String(meeting.id), 'confirm')}>Confirm</button>}{meeting.status === 'proposed' && user.role === 'student' && <button className="button-primary compact" onClick={() => void action(String(meeting.id), 'confirm')}>Accept</button>}<button className="icon-button" aria-label="Download calendar event" onClick={() => void calendar(String(meeting.id))}><CalendarDays size={16} /></button>{meeting.status === 'confirmed' && <button className="button-secondary compact" onClick={() => void action(String(meeting.id), 'cancel')}>Cancel</button>}</article>)}{!meetings.length && <div className="market-empty"><strong>No meetings scheduled</strong><span>Meeting requests and confirmations will appear here.</span></div>}</div></section><footer className="global-footer">NexCareer provides guidance; it does not guarantee job placement or replace human counselors.</footer></main>;
}