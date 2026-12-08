import apiClient from './api';

// Phase 3 report management API interface.
export const reportService = {
  createLostReport: async (formData) => {
    const { data } = await apiClient.post('/api/reports/lost', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  createFoundReport: async (formData) => {
    const { data } = await apiClient.post('/api/reports/found', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  listPublicItems: async (params = {}) => {
    const { data } = await apiClient.get('/api/reports', { params });
    return data;
  },
  getMyReports: async () => {
    const { data } = await apiClient.get('/api/reports/mine');
    return data;
  },
  updateReport: async (reportId, payload) => {
    const { data } = await apiClient.patch(`/api/reports/${reportId}`, payload);
    return data;
  },
  deleteReport: async (reportId) => {
    const { data } = await apiClient.delete(`/api/reports/${reportId}`);
    return data;
  },
};
