import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api/client';
import { useAuthStore } from '../store/authStore';
import {
  SuperAdminAdminsPage,
  SuperAdminModelsPage,
  SuperAdminScraperPage,
  SuperAdminSystemPage,
} from './SuperAdminPages';

vi.mock('../api/client', () => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

describe('superadmin pages', () => {
  beforeEach(() => {
    useAuthStore.setState({
      accessToken: 'token',
      user: { id: 'super-1', email: 'superadmin@nexcareer.internal', role: 'super_admin', full_name: 'Root Admin' },
    });
  });

  it('renders model management page and lists models', async () => {
    vi.mocked(api.get).mockImplementation(async (url) => {
      if (url === '/superadmin/models') {
        return {
          data: {
            items: [
              {
                id: 'mod-1',
                model_name: 'career_xgb',
                version: 'v1.0.0',
                status: 'active',
                trained_on: 'seed',
                n_rows: 3000,
                metrics: { accuracy: 0.89, macro_f1: 0.88 },
                promoted_by: 'system',
              },
            ],
            total: 1,
          },
        } as never;
      }
      if (url.includes('/superadmin/training-runs')) {
        return { data: { items: [], total: 0 } } as never;
      }
      return { data: { items: [] } } as never;
    });

    render(
      <MemoryRouter>
        <SuperAdminModelsPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'AI Model Management' })).toBeInTheDocument();
    expect(await screen.findByText('career_xgb (1 versions)')).toBeInTheDocument();
    expect(await screen.findByText('v1.0.0')).toBeInTheDocument();
  });

  it('renders scraper governance page and allows triggering run', async () => {
    vi.mocked(api.get).mockImplementation(async (url) => {
      if (url === '/superadmin/scraper/schedules') {
        return {
          data: {
            items: [
              { source: 'rozee', cron: '0 */6 * * *', enabled: true },
            ],
          },
        } as never;
      }
      if (url.includes('/superadmin/scraper/runs')) {
        return {
          data: {
            items: [
              { id: 'run-1', source: 'rozee', status: 'completed', postings_new: 15, postings_dupe: 3 },
            ],
            total: 1,
          },
        } as never;
      }
      return { data: { items: [] } } as never;
    });

    vi.mocked(api.post).mockResolvedValueOnce({ data: { scrape_run_id: 'run-new' } } as never);

    render(
      <MemoryRouter>
        <SuperAdminScraperPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Scraper Governance' })).toBeInTheDocument();
    expect((await screen.findAllByText('rozee')).length).toBeGreaterThan(0);

    const runBtn = screen.getByRole('button', { name: /run now/i });
    fireEvent.click(runBtn);

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/superadmin/scraper/run', { source: 'rozee' }));
  });

  it('renders system health and audit log page', async () => {
    vi.mocked(api.get).mockImplementation(async (url) => {
      if (url === '/superadmin/system/health') {
        return {
          data: {
            overall: 'ok',
            components: {
              mongo: { status: 'ok' },
              redis: { status: 'ok' },
              ai_engine: { status: 'ok' },
            },
          },
        } as never;
      }
      if (url.includes('/superadmin/audit-logs')) {
        return {
          data: {
            items: [
              { id: 'audit-1', action: 'model.activated', resource_type: 'model', resource_id: 'career_xgb', role: 'super_admin' },
            ],
            total: 1,
          },
        } as never;
      }
      if (url === '/superadmin/settings') {
        return {
          data: {
            flags: { scraper_linkedin_enabled: false },
          },
        } as never;
      }
      return { data: {} } as never;
    });

    render(
      <MemoryRouter>
        <SuperAdminSystemPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'System & Audit' })).toBeInTheDocument();
    expect(await screen.findByText(/mongo/i)).toBeInTheDocument();
    expect(await screen.findByText('model.activated')).toBeInTheDocument();
  });

  it('renders university admins governance and provisions a head admin', async () => {
    vi.mocked(api.get).mockImplementation(async (url) => {
      if (url === '/superadmin/admins') {
        return {
          data: {
            items: [
              {
                id: 'adm-1',
                full_name: 'Dr. Head Admin',
                email: 'headadmin@nu.edu.pk',
                role: 'admin',
                department: 'Computer Science',
                is_head_admin: true,
                is_active: true,
                created_at: '2026-10-06T12:00:00Z',
              },
            ],
            total: 1,
          },
        } as never;
      }
      return { data: {} } as never;
    });

    vi.mocked(api.post).mockResolvedValueOnce({
      data: {
        message: 'Head Admin provisioned successfully',
        user: {
          id: 'adm-2',
          full_name: 'Dr. New Admin',
          email: 'newadmin@nu.edu.pk',
          temp_password: 'Welcome1234!',
        },
      },
    } as never);

    render(
      <MemoryRouter>
        <SuperAdminAdminsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/University Administration & Head Admin Provisioning/i)).toBeInTheDocument();
    expect(await screen.findByText('Dr. Head Admin')).toBeInTheDocument();
    expect(await screen.findByText('headadmin@nu.edu.pk')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Full Name \*/i), { target: { value: 'Dr. New Admin' } });
    fireEvent.change(screen.getByLabelText(/University Email \*/i), { target: { value: 'newadmin@nu.edu.pk' } });
    fireEvent.click(screen.getByRole('button', { name: /Provision Head Admin/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/superadmin/head-admin/create', {
        name: 'Dr. New Admin',
        email: 'newadmin@nu.edu.pk',
        department: 'Computer Science',
        password: undefined,
      });
    });
  });
});

