import axios from 'axios';
import type { InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '../store/authStore';

declare module 'axios' {
  interface InternalAxiosRequestConfig {
    retriedAfterRefresh?: boolean;
  }
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

let refreshRequest: Promise<string | null> | null = null;

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!axios.isAxiosError(error)) return Promise.reject(error);
    const original = error.config;
    if (
      error.response?.status !== 401 ||
      !original ||
      original.retriedAfterRefresh ||
      /\/auth\/(login|register|refresh|forgot-password|reset-password)$/.test(original.url || '')
    ) {
      return Promise.reject(error);
    }

    original.retriedAfterRefresh = true;
    refreshRequest ??= api
      .post<{ access_token: string }>('/auth/refresh')
      .then(({ data }) => {
        useAuthStore.getState().setAccessToken(data.access_token);
        return data.access_token;
      })
      .catch(() => {
        useAuthStore.getState().clearSession();
        return null;
      })
      .finally(() => {
        refreshRequest = null;
      });

    const accessToken = await refreshRequest;
    if (!accessToken) return Promise.reject(error);
    original.headers.Authorization = `Bearer ${accessToken}`;
    return api(original);
  },
);