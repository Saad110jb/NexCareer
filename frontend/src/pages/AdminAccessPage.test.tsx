import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AdminAccessPage } from './AdminAccessPage';
import { useAuthStore } from '../store/authStore';
import { api } from '../api/client';

vi.mock('../api/client', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('AdminAccessPage', () => {
  beforeEach(() => {
    useAuthStore.setState({
      accessToken: 'token',
      user: {
        id: 'admin-1',
        email: 'admin@nu.edu.pk',
        role: 'super_admin',
        full_name: 'Super Admin',
      },
    });
    vi.mocked(api.get).mockImplementation(async (url) => ({
      data: url.includes('/requests')
        ? { items: [], total: 0, page: 1, page_size: 100 }
        : {
            items: [{ id: 'auth-1', email: 'student@nu.edu.pk', role: 'student', status: 'authorized' }],
            total: 1,
            page: 1,
            page_size: 100,
          },
    }) as never);
  });

  it('lists authorized users and revokes access', async () => {
    render(<MemoryRouter><AdminAccessPage /></MemoryRouter>);

    expect(await screen.findByText('student@nu.edu.pk')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Revoke student@nu.edu.pk' }));

    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/access/authorized/student%40nu.edu.pk'));
  });
});