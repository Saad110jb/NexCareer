import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StudentCareerPage, StudentDashboardPage, StudentInterestsPage, StudentMarketPage, StudentProfilePage } from './StudentPages';
import { api } from '../api/client';
import { useAuthStore } from '../store/authStore';

vi.mock('../api/client', () => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

const prediction = {
  model_version: 'v1',
  data_quality_flag: 'based_on_limited_data',
  top_paths: [
    { career_id: 'software_engineer', probability: 0.7, calibrated_confidence: 0.65, shap_top_features: [{ name: 'skill_python', contribution: 0.4 }] },
    { career_id: 'data_scientist', probability: 0.2, calibrated_confidence: 0.2, shap_top_features: [] },
    { career_id: 'product_manager', probability: 0.1, calibrated_confidence: 0.1, shap_top_features: [] },
  ],
};

describe('student career flow', () => {
  beforeEach(() => {
    useAuthStore.setState({
      accessToken: 'token',
      user: { id: 'student-1', email: 'student@nu.edu.pk', role: 'student', full_name: 'Alex Student' },
    });
    vi.mocked(api.get).mockImplementation(async (url) => ({
      data: url.includes('/predictions') ? prediction : { profile_completeness: 80, cgpa: 3.4, current_semester: 6, completed_courses: [] },
    }) as never);
  });

  it('shows student overview and synthetic-model quality warning', async () => {
    render(<MemoryRouter><StudentDashboardPage /></MemoryRouter>);
    expect(await screen.findByText('Good to see you, Alex')).toBeInTheDocument();
    expect(screen.getByText(/based on limited synthetic training data/i)).toBeInTheDocument();
    expect(screen.getByText('Software Engineer')).toBeInTheDocument();
  });

  it('runs and renders top career explanations', async () => {
    vi.mocked(api.get).mockRejectedValueOnce(new Error('No current prediction'));
    vi.mocked(api.post).mockResolvedValue({ data: prediction } as never);
    render(<MemoryRouter><StudentCareerPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /run prediction/i }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/predictions/run'));
    expect(await screen.findByRole('heading', { name: 'Software Engineer' })).toBeInTheDocument();
    expect(screen.getByText('Python')).toBeInTheDocument();
  });

  it('edits academic details and appends a course row', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { cgpa: null, current_semester: null, completed_courses: [], interest_tags: [], profile_completeness: 0 } } as never);
    vi.mocked(api.put).mockResolvedValue({ data: { profile_completeness: 60 } } as never);
    render(<MemoryRouter><StudentProfilePage /></MemoryRouter>);

    fireEvent.change(await screen.findByLabelText('CGPA (0–4)'), { target: { value: '3.5' } });
    fireEvent.change(screen.getByLabelText('Current semester (1–8)'), { target: { value: '6' } });
    fireEvent.change(screen.getByLabelText('Course code'), { target: { value: 'CS-301' } });
    fireEvent.change(screen.getByLabelText('Course title'), { target: { value: 'Algorithms' } });
    fireEvent.click(screen.getByRole('button', { name: /add row/i }));
    fireEvent.click(screen.getByRole('button', { name: /save profile/i }));

    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/profile/me', expect.objectContaining({ cgpa: 3.5, current_semester: 6 })));
    expect(screen.getByText('CS-301')).toBeInTheDocument();
  });

  it('reviews parsed transcript rows before confirming them', async () => {
    const parsedCourse = { course_code: 'CS-901', course_title: 'Distributed Systems', grade: 'A-', grade_points: 3.7, semester: 7, credit_hours: 3, skill_ids: [] };
    vi.mocked(api.get).mockImplementation(async (url) => ({
      data: url.startsWith('/tasks/')
        ? { task_id: 'task-1', status: 'success', result: { completed_courses: [parsedCourse], cgpa: 3.65 } }
        : { cgpa: null, current_semester: null, completed_courses: [], interest_tags: [], profile_completeness: 0 },
    }) as never);
    vi.mocked(api.post).mockImplementation(async (url) => ({
      data: url === '/profile/me/transcript' ? { task_id: 'task-1', status: 'queued' } : { completed_courses: [parsedCourse] },
    }) as never);
    render(<MemoryRouter><StudentProfilePage /></MemoryRouter>);

    fireEvent.change(await screen.findByLabelText(/parse transcript/i), {
      target: { files: [new File(['%PDF-1.7'], 'transcript.pdf', { type: 'application/pdf' })] },
    });
    expect(await screen.findByText(/CS-901 · Distributed Systems/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /confirm parsed rows/i }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/profile/me/transcript/confirm', expect.objectContaining({
      task_id: 'task-1',
      cgpa: 3.65,
      completed_courses: [parsedCourse],
    })));
  });

  it('confirms AI-suggested interests from canonical domains', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { items: [{ id: 'domain-1', name: 'Data', tags: ['Machine Learning'] }] } } as never);
    vi.mocked(api.post).mockResolvedValue({ data: { suggested_tags: [{ domain: 'Data', domain_id: 'domain-1', tag: 'Machine Learning', confidence: 0.9 }], needs_more_detail: false } } as never);
    vi.mocked(api.put).mockResolvedValue({ data: {} } as never);
    render(<MemoryRouter><StudentInterestsPage /></MemoryRouter>);

    fireEvent.change(await screen.findByLabelText(/describe the work or topics/i), { target: { value: 'I like data and machine learning research' } });
    fireEvent.click(screen.getByRole('button', { name: /suggest interest areas/i }));
    fireEvent.click(await screen.findByRole('button', { name: /machine learning/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm selected areas/i }));

    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/interests/me', expect.objectContaining({
      interest_tags: [{ domain_id: 'domain-1', tag: 'Machine Learning', confidence: 0.9, source: 'manual' }],
    })));
  });

  it('shows current market demand and salary data', async () => {
    vi.mocked(api.get).mockImplementation(async (url) => ({
      data: url.includes('/market/skills')
        ? { items: [{ skill_id: 'skill-1', name: 'Python', posting_count: 120 }] }
        : { generated_at: '2026-10-01T00:00:00Z', posting_count: 2000, per_career: { 'career-1': [{ skill_id: 'skill-1' }] }, salary_stats_per_career: { 'career-1': { min: 80000, median: 120000, max: 180000 } } },
    }) as never);
    render(<MemoryRouter><StudentMarketPage /></MemoryRouter>);

    expect(await screen.findByRole('heading', { name: 'Market intelligence' })).toBeInTheDocument();
    expect(await screen.findByText('Python')).toBeInTheDocument();
    expect(screen.getByText('80,000 - 180,000')).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/market/snapshots/latest');
  });
});