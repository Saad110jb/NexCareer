import { AxiosHeaders } from 'axios';
import { beforeEach, describe, expect, it } from 'vitest';
import { api } from './client';
import { useAuthStore } from '../store/authStore';

describe('api client interceptors', () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: null, user: null });
    document.cookie = 'nexcareer_csrf=; Max-Age=0; path=/';
  });

  it('attaches Bearer token and X-CSRF-Token on mutating requests', async () => {
    useAuthStore.setState({ accessToken: 'jwt-123', user: null });
    document.cookie = 'nexcareer_csrf=csrf-token-abc; path=/';

    const handlers = (api.interceptors.request as unknown as {
      handlers: Array<{ fulfilled: (cfg: Record<string, unknown>) => Record<string, unknown> }>;
    }).handlers;
    const handler = handlers[0];
    expect(handler).toBeDefined();
    if (!handler) return;
    const config = handler.fulfilled({
      method: 'post',
      url: '/auth/refresh',
      headers: new AxiosHeaders(),
    });

    const headers = config.headers as AxiosHeaders;
    expect(headers.get('Authorization')).toBe('Bearer jwt-123');
    expect(headers.get('X-CSRF-Token')).toBe('csrf-token-abc');
  });

  it('does not attach X-CSRF-Token on safe GET requests', () => {
    document.cookie = 'nexcareer_csrf=csrf-token-abc; path=/';

    const handlers = (api.interceptors.request as unknown as {
      handlers: Array<{ fulfilled: (cfg: Record<string, unknown>) => Record<string, unknown> }>;
    }).handlers;
    const handler = handlers[0];
    expect(handler).toBeDefined();
    if (!handler) return;
    const config = handler.fulfilled({
      method: 'get',
      url: '/profile/me',
      headers: new AxiosHeaders(),
    });

    const headers = config.headers as AxiosHeaders;
    expect(headers.get('X-CSRF-Token')).toBeUndefined();
  });
});
