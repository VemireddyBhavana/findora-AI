import apiClient from './api';

export const verificationService = {
  startChallenge: async (claimId) => {
    const { data } = await apiClient.post(`/api/claims/${claimId}/verification/start`);
    return data;
  },
  getChallenge: async (claimId) => {
    const { data } = await apiClient.get(`/api/claims/${claimId}/verification`);
    return data;
  },
  submitAnswers: async (claimId, answers) => {
    const { data } = await apiClient.post(`/api/claims/${claimId}/verification/submit`, {
      answers,
    });
    return data;
  },
};
