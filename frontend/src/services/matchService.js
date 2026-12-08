import apiClient from './api';

export const matchService = {
  listMatches: async () => {
    const { data } = await apiClient.get('/api/matches');
    return data;
  },
  getMatchDetails: async (matchId) => {
    const { data } = await apiClient.get(`/api/matches/${matchId}`);
    return data;
  },
  getMatchesForReport: async (reportType, reportId) => {
    const { data } = await apiClient.get(`/api/matches/report/${reportType}/${reportId}`);
    return data;
  },
};
