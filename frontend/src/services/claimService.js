import apiClient from './api';

export const claimService = {
  createClaim: async (matchId) => {
    const { data } = await apiClient.post('/api/claims', { match_id: matchId });
    return data;
  },
  listClaims: async () => {
    const { data } = await apiClient.get('/api/claims');
    return data;
  },
  listMyClaims: async () => {
    const { data } = await apiClient.get('/api/claims/me');
    return data;
  },
  listReviewClaims: async () => {
    const { data } = await apiClient.get('/api/claims/review');
    return data;
  },
  getClaim: async (claimId) => {
    const { data } = await apiClient.get(`/api/claims/${claimId}`);
    return data;
  },
  cancelClaim: async (claimId) => {
    const { data } = await apiClient.post(`/api/claims/${claimId}/cancel`);
    return data;
  },
  requestManualReview: async (claimId, notes = '') => {
    const { data } = await apiClient.post(`/api/claims/${claimId}/request-review`, { notes });
    return data;
  },
  approveClaim: async (claimId, notes = '') => {
    const { data } = await apiClient.post(`/api/claims/${claimId}/approve`, { notes });
    return data;
  },
  rejectClaim: async (claimId, reason) => {
    const { data } = await apiClient.post(`/api/claims/${claimId}/reject`, { reason });
    return data;
  },
};
