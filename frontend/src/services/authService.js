import apiClient from './api';

// Phase 3 authentication API interface (not executed automatically in Phase 2).
export const authService = {
  login: async (credentials) => {
    const { data } = await apiClient.post('/api/auth/login', credentials);
    return data;
  },
  register: async (payload) => {
    const { data } = await apiClient.post('/api/auth/register', payload);
    return data;
  },
  getCurrentUser: async () => {
    const { data } = await apiClient.get('/api/auth/me');
    return data;
  },
};
