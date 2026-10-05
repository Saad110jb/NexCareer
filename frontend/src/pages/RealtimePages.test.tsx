import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api/client';
import { useAuthStore } from '../store/authStore';
import { NotificationPage, MessagesPage, MeetingsPage } from './RealtimePages';

vi.mock('../api/client', () => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

describe('realtime pages', () => {
  beforeEach(() => {
    useAuthStore.setState({
      accessToken: 'token',
      user: { id: 'student-1', email: 'student@nu.edu.pk', role: 'student', full_name: 'Alex Student' },
    });
    vi.mocked(api.post).mockImplementation(async (url) => {
      if (url === '/ws/ticket') {
        return { data: { ticket: 'fake-ticket' } } as never;
      }
      return { data: {} } as never;
    });
  });

  it('renders notifications and allows marking them as read', async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: {
        items: [
          { id: 'notif-1', title: 'New Career Recommendation', body: 'Check out your updated path', type: 'recs_ready' },
        ],
        total: 1,
      },
    } as never);
    vi.mocked(api.post).mockResolvedValueOnce({ data: { ticket: 'fake-ticket' } } as never);
    vi.mocked(api.post).mockResolvedValueOnce({ data: { success: true } } as never);

    render(
      <MemoryRouter>
        <NotificationPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Notifications' })).toBeInTheDocument();
    expect(await screen.findByText('New Career Recommendation')).toBeInTheDocument();

    const markReadBtn = screen.getByRole('button', { name: /mark read/i });
    fireEvent.click(markReadBtn);

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/notifications/notif-1/read'));
  });

  it('renders messages page with conversations and message list', async () => {
    vi.mocked(api.get).mockImplementation(async (url) => {
      if (url === '/conversations') {
        return {
          data: {
            items: [
              { id: 'conv-1', participant_ids: ['student-1', 'counselor-1'], unread_counts: { 'student-1': 1 } },
            ],
          },
        } as never;
      }
      if (url.includes('/conversations/conv-1/messages')) {
        return {
          data: {
            items: [
              { id: 'msg-1', sender_id: 'counselor-1', body: 'Hello Alex, let us discuss electives.', created_at: '2026-10-04T10:00:00Z' },
            ],
          },
        } as never;
      }
      return { data: { items: [] } } as never;
    });

    render(
      <MemoryRouter>
        <MessagesPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Messages' })).toBeInTheDocument();
    expect(await screen.findByText('Hello Alex, let us discuss electives.')).toBeInTheDocument();
  });

  it('renders meetings page with scheduled meetings', async () => {
    vi.mocked(api.get).mockImplementation(async (url) => {
      if (url === '/meetings') {
        return {
          data: {
            items: [
              { id: 'meet-1', title: 'Advising Session', start_at: '2026-10-10T10:00:00Z', status: 'confirmed', agenda: 'Review degree audit' },
            ],
          },
        } as never;
      }
      return { data: { items: [] } } as never;
    });

    render(
      <MemoryRouter>
        <MeetingsPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Meetings' })).toBeInTheDocument();
    expect(await screen.findByText('Advising Session')).toBeInTheDocument();
  });
});
