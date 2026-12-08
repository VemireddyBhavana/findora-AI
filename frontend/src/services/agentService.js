import apiClient from './api';

export const agentService = {
  getAgentsOverview: async () => {
    const { data } = await apiClient.get('/api/agents/status');
    return data;
  },
};
