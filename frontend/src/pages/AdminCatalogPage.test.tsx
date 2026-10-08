import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminCatalogPage } from './AdminCatalogPage';
import { api } from '../api/client';
import { useAuthStore } from '../store/authStore';

vi.mock('../api/client', () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

describe('AdminCatalogPage', () => {
  beforeEach(() => {
    useAuthStore.setState({
      accessToken: 'token',
      user: { id: 'admin', email: 'admin@nu.edu.pk', role: 'admin', full_name: 'Admin' },
    });
    vi.mocked(api.get).mockImplementation(async (url) => ({
      data: { items: url.includes('/courses')
        ? [{ id: 'course-1', code: 'CS-401', title: 'Applied Data', department: 'CS', status: 'offered', seats_total: 30, seats_taken: 8 }]
        : url.includes('/domains')
          ? [{ id: 'domain-1', name: 'Data', slug: 'data' }]
          : [{ id: 'skill-1', name: 'Python', slug: 'python', category: 'technical', domain_id: 'domain-1' }] },
    }) as never);
  });

  it('shows courses and switches to canonical taxonomy', async () => {
    render(<MemoryRouter><AdminCatalogPage /></MemoryRouter>);
    expect(await screen.findByText('Applied Data')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /domains & skills/i }));
    expect(await screen.findByText('Python')).toBeInTheDocument();
  });

  it('renders embedding column and triggers embedding generation', async () => {
    vi.mocked(api.get).mockImplementation(async (url) => ({
      data: {
        items: url.includes('/courses')
          ? [
              { id: 'c-1', code: 'CS-020', title: 'NLP', department: 'CS', status: 'offered', seats_total: 40, seats_taken: 0, has_embedding: true },
              { id: 'c-2', code: 'CS-040', title: 'AI', department: 'CS', status: 'offered', seats_total: 40, seats_taken: 0, has_embedding: false },
            ]
          : [],
      },
    }) as never);
    vi.mocked(api.post).mockResolvedValueOnce({ data: { success: true } } as never);

    render(<MemoryRouter><AdminCatalogPage /></MemoryRouter>);
    expect(await screen.findByText('CS-020')).toBeInTheDocument();

    expect(screen.getByText('Embedding')).toBeInTheDocument();
    expect(screen.getByText('Yes')).toBeInTheDocument();
    expect(screen.getByText('No')).toBeInTheDocument();

    // Click No to generate embedding for CS-040
    fireEvent.click(screen.getByText('No'));
    expect(api.post).toHaveBeenCalledWith('/admin/courses/c-2/embed');
  });
});