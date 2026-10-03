import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api/client';
import { useAuthStore } from '../store/authStore';
import { CounselorDashboardPage } from './CounselorPages';

vi.mock('../api/client', () => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

describe('counselor workspace', () => {
  beforeEach(() => {
    useAuthStore.setState({
      accessToken: 'token',
      user: { id: 'counselor-1', email: 'counselor@nu.edu.pk', role: 'counselor', full_name: 'Taylor Counselor' },
    });
    vi.mocked(api.get).mockImplementation(async (url) => ({
      data: url.endsWith('/students?page=1&page_size=100')
        ? { items: [{ id: 'student-1', full_name: 'Jamie Student', batch: '2025', department: 'Computer Science' }] }
        : url.endsWith('/alignment')
          ? { alignment_score: 75, courses: [], data_stale: false }
          : { student: { id: 'student-1', full_name: 'Jamie Student', batch: '2025', department: 'Computer Science' }, profile: { cgpa: 3.4, current_semester: 6, profile_completeness: 80 }, risk_flags: [], notes: [], recommendations: { id: 'rec-1', items: [] } },
    }) as never);
  });

  it('loads assigned students and saves a counselor-only note', async () => {
    vi.mocked(api.post).mockResolvedValue({ data: { id: 'note-1', body: 'Review course plan', visibility: 'counselor_only', created_at: '2026-10-03T00:00:00Z' } } as never);
    render(<MemoryRouter><CounselorDashboardPage /></MemoryRouter>);

    expect(await screen.findByRole('heading', { name: 'Student support' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Jamie Student' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Add a note'), { target: { value: 'Review course plan' } });
    fireEvent.click(screen.getByRole('button', { name: /save note/i }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/counselor/students/student-1/notes', {
      body: 'Review course plan', visibility: 'counselor_only', tags: [],
    }));
    expect(await screen.findByText('Review course plan')).toBeInTheDocument();
  });
});