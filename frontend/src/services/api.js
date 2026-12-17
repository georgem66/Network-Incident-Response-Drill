import axios from 'axios';

// Empty by default: requests go to the same origin under /api and are proxied to
// the API by Vite (dev/preview) or nginx (Docker). Set VITE_API_URL only when the
// API is hosted on a different origin.
const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export const apiBaseUrl = API_BASE_URL;

const api = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  timeout: 15000,
  withCredentials: true,
});

export const readCookie = (name) => {
  if (typeof document === 'undefined') return null;
  const prefix = `${name}=`;
  const entry = document.cookie.split('; ').find((part) => part.startsWith(prefix));
  if (!entry) return null;
  try {
    return decodeURIComponent(entry.slice(prefix.length));
  } catch {
    return entry.slice(prefix.length);
  }
};

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

// Sends the readable ir_csrf cookie value as a header on every mutating request.
api.interceptors.request.use((config) => {
  const method = (config.method || 'get').toUpperCase();
  if (!SAFE_METHODS.includes(method)) {
    const token = readCookie('ir_csrf');
    if (token) {
      config.headers['X-CSRF-Token'] = token;
    }
  }
  return config;
});

const AUTH_PATHS = ['/auth/login', '/auth/register', '/auth/demo', '/auth/refresh', '/auth/csrf', '/auth/logout', '/auth/change-password'];

let refreshPromise = null;

export function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = api.post('/auth/refresh').finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

// On an expired access cookie, refresh once and retry the original request.
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const url = original?.url || '';
    const isAuthCall = AUTH_PATHS.some((path) => url.includes(path));
    if (error.response?.status === 401 && original && !original._retried && !isAuthCall) {
      original._retried = true;
      try {
        await refreshSession();
        return api(original);
      } catch {
        if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
        return Promise.reject(error);
      }
    }
    return Promise.reject(error);
  }
);

// Makes sure a CSRF cookie exists before a state-changing request from a fresh browser.
export async function ensureCsrfToken() {
  if (!readCookie('ir_csrf')) {
    await api.get('/auth/csrf');
  }
}

export const authService = {
  csrf: () => api.get('/auth/csrf'),
  login: (credentials) => api.post('/auth/login', credentials),
  register: (userData) => api.post('/auth/register', userData),
  startDemo: () => api.post('/auth/demo'),
  refresh: () => refreshSession(),
  logout: () => api.post('/auth/logout'),
  getCurrentUser: () => api.get('/auth/me'),
  changePassword: (payload) => api.post('/auth/change-password', payload),
};

export const scenarioService = {
  getAll: (params) => api.get('/scenarios', { params }),
  getById: (id) => api.get(`/scenarios/${id}`),
  create: (payload) => api.post('/scenarios', payload),
  update: (id, payload) => api.put(`/scenarios/${id}`, payload),
  setPublished: (id, isPublished) => api.patch(`/scenarios/${id}/publish`, { isPublished }),
  remove: (id) => api.delete(`/scenarios/${id}`),
};

export const incidentService = {
  start: (scenarioId) => api.post('/incidents', { scenarioId }),
  getAll: (params) => api.get('/incidents', { params }),
  getById: (id) => api.get(`/incidents/${id}`),
  submitStep: (id, payload) => api.post(`/incidents/${id}/step`, payload),
  useHint: (id, step) => api.post(`/incidents/${id}/hint`, { step }),
};

export const toolsService = {
  getWiresharkData: (params) => api.get('/tools/wireshark', { params }),
  getSuricataAlerts: (params) => api.get('/tools/suricata', { params }),
  getSyslogData: (params) => api.get('/tools/syslog', { params }),
};

export const scoresService = {
  getLeaderboard: (params) => api.get('/scores/leaderboard', { params }),
  getUserScores: () => api.get('/scores/user'),
  getAllAttempts: (params) => api.get('/scores/attempts', { params }),
};

export const userService = {
  getAllUsers: () => api.get('/users'),
  updateProfile: (payload) => api.put('/users/profile', payload),
};

export default api;
