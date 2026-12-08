import apiClient from './api';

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
  getLostReport: async (reportId) => {
    const { data } = await apiClient.get(`/api/reports/lost/${reportId}`);
    return data;
  },
  getFoundReport: async (reportId) => {
    const { data } = await apiClient.get(`/api/reports/found/${reportId}`);
    return data;
  },
  getMyReports: async () => {
    const { data } = await apiClient.get('/api/reports/me');
    return data;
  },
  updateLostReport: async (reportId, payload) => {
    const { data } = await apiClient.patch(`/api/reports/lost/${reportId}`, payload);
    return data;
  },
  updateFoundReport: async (reportId, payload) => {
    const { data } = await apiClient.patch(`/api/reports/found/${reportId}`, payload);
    return data;
  },
  deleteLostReport: async (reportId) => {
    const { data } = await apiClient.delete(`/api/reports/lost/${reportId}`);
    return data;
  },
  deleteFoundReport: async (reportId) => {
    const { data } = await apiClient.delete(`/api/reports/found/${reportId}`);
    return data;
  },
  getReportAnalysis: async (reportType, reportId) => {
    const { data } = await apiClient.get(`/api/reports/${reportType}/${reportId}/analysis`);
    return data;
  },
};
