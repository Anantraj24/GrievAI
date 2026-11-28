import axios from 'axios';

/**
 * Resolve backend API v1 base URL without duplicating `/api/v1`.
 * Supports bare origins (`https://host`), relative prefixes (`/api/v1`),
 * and full versioned URLs (`https://host/api/v1`).
 */
export function resolveApiBaseUrl(rawUrl?: string): string {
  const cleaned = (rawUrl ?? '').trim().replace(/\/+$/, '');
  if (!cleaned) {
    return 'http://localhost:8000/api/v1';
  }
  if (cleaned.endsWith('/api/v1')) {
    return cleaned;
  }
  return `${cleaned}/api/v1`;
}

const BASE_URL = resolveApiBaseUrl(import.meta.env.VITE_API_URL);

export const api = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30_000,
});

// Request interceptor — attach JWT Bearer token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token');
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// Response interceptor — handle global 401 (expired/invalid token)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401) {
      const pathname = window.location.pathname;
      if (pathname !== '/login' && pathname !== '/register') {
        localStorage.removeItem('access_token');
        localStorage.removeItem('grievai_current_user');
        localStorage.removeItem('grievai_current_role');
        window.location.replace('/login');
      }
    }
    return Promise.reject(error);
  },
);
