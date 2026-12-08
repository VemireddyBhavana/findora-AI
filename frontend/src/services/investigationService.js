import apiClient from './api';

export const investigationService = {
  listInvestigations: async () => {
    const { data } = await apiClient.get('/api/investigations');
    return data;
  },
  getInvestigation: async (investigationId) => {
    const { data } = await apiClient.get(`/api/investigations/${investigationId}`);
    return data;
  },
  getLogs: async (investigationId) => {
    const { data } = await apiClient.get(`/api/investigations/${investigationId}/logs`);
    return data;
  },
  retryInvestigation: async (investigationId) => {
    const { data } = await apiClient.post(`/api/investigations/retry/${investigationId}`);
    return data;
  },
  exportReportCsv: async (investigationId) => {
    const response = await apiClient.get(`/api/investigations/${investigationId}/export`, {
      responseType: 'blob',
    });
    return response.data;
  },
};
