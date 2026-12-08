import apiClient from './api';

export const recoveryService = {
  generateToken: async (claimId) => {
    const { data } = await apiClient.post(`/api/claims/${claimId}/recovery/generate`);
    return data;
  },
  regenerateToken: async (claimId) => {
    const { data } = await apiClient.post(`/api/claims/${claimId}/recovery/regenerate`);
    return data;
  },
  getStatus: async (claimId) => {
    const { data } = await apiClient.get(`/api/claims/${claimId}/recovery/status`);
    return data;
  },
  revokeToken: async (claimId) => {
    const { data } = await apiClient.post(`/api/claims/${claimId}/recovery/revoke`);
    return data;
  },
  validateToken: async (token) => {
    const { data } = await apiClient.post('/api/recovery/validate', { token });
    return data;
  },
  confirmHandover: async (token) => {
    const { data } = await apiClient.post('/api/recovery/confirm', { token });
    return data;
  },
};
