import apiClient from './api';

// Phase 3 admin approval and QR recovery API interface.
export const recoveryService = {
  listAdminClaims: async () => {
    const { data } = await apiClient.get('/api/recovery/admin/claims');
    return data;
  },
  decideClaim: async (claimId, decision, notes = '') => {
    const { data } = await apiClient.post(
      `/api/recovery/admin/claims/${claimId}/decision`,
      { decision, notes }
    );
    return data;
  },
  confirmCollection: async (collectionCode) => {
    const { data } = await apiClient.post('/api/recovery/collect', {
      collection_code: collectionCode,
    });
    return data;
  },
};
