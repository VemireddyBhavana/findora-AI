import apiClient from './api';

export const adminService = {
  getStats: async () => {
    const { data } = await apiClient.get('/api/admin/stats');
    return data;
  },
  listReports: async (params = {}) => {
    const { data } = await apiClient.get('/api/admin/reports', { params });
    return data;
  },
};
