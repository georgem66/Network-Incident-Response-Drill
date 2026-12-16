import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001';

const api = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  timeout: 10000,
});

export const apiBaseUrl = API_BASE_URL;

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// A failed login/registration should surface its error in the form, not reload the page.
const AUTH_PATHS = ['/auth/login', '/auth/register'];

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const requestUrl = error.config?.url || '';
    const isAuthAttempt = AUTH_PATHS.some((path) => requestUrl.includes(path));
    if (error.response?.status === 401 && !isAuthAttempt && window.location.pathname !== '/login') {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export const authService = {
  login: (credentials) => api.post('/auth/login', credentials),
  register: (userData) => api.post('/auth/register', userData),
  getCurrentUser: () => api.get('/auth/me'),
};

export const scenarioService = {
  getAll: (params) => api.get('/scenarios', { params }),
  getById: (id) => api.get(`/scenarios/${id}`),
  getHints: (id, step) => api.get(`/scenarios/${id}/hints`, { params: { step } }),
};

export const incidentService = {
  start: (scenarioId) => api.post('/incidents', { scenarioId }),
  getAll: (params) => api.get('/incidents', { params }),
  getById: (id) => api.get(`/incidents/${id}`),
  updateStep: (id, data) => api.put(`/incidents/${id}/step`, data),
  useHint: (id) => api.post(`/incidents/${id}/hint`),
};

export const toolsService = {
  getWiresharkData: (params) => api.get('/tools/wireshark', { params }),
  getSuricataAlerts: (params) => api.get('/tools/suricata', { params }),
  getSyslogData: (params) => api.get('/tools/syslog', { params }),
};

export const scoresService = {
  getLeaderboard: (params) => api.get('/scores/leaderboard', { params }),
  getUserScores: () => api.get('/scores/user'),
};

export const userService = {
  getAllUsers: () => api.get('/users'),
};

export default api;
