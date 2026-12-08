import apiClient from './api';

// Phase 3 confidential ownership verification API interface.
export const verificationService = {
  getChallenge: async (matchId) => {
    const { data } = await apiClient.get(`/api/verification/${matchId}`);
    return data;
  },
  submitAnswers: async (matchId, answers) => {
    const { data } = await apiClient.post(`/api/verification/${matchId}/submit`, {
      answers,
    });
    return data;
  },
};
