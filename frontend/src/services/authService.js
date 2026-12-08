import apiClient from './api';

export const authService = {
  register: async (payload) => {
    const { data } = await apiClient.post('/api/auth/register', payload);
    return data;
  },
  login: async (credentials) => {
    const { data } = await apiClient.post('/api/auth/login', credentials);
    return data;
  },
  logout: async () => {
    const { data } = await apiClient.post('/api/auth/logout');
    return data;
  },
  getCurrentUser: async () => {
    const { data } = await apiClient.get('/api/auth/me');
    return data;
  },
  updateProfile: async (payload) => {
    const { data } = await apiClient.patch('/api/auth/me', payload);
    return data;
  },
};
