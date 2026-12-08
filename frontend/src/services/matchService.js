import apiClient from './api';

// Phase 3/4 AI matching API interface.
export const matchService = {
  listMatches: async (params = {}) => {
    const { data } = await apiClient.get('/api/matches', { params });
    return data;
  },
  getMatchDetails: async (matchId) => {
    const { data } = await apiClient.get(`/api/matches/${matchId}`);
    return data;
  },
};
