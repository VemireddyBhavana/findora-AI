import apiClient from './api';

// Phase 3 multi-agent status and execution log API interface.
export const agentService = {
  getAgentsOverview: async () => {
    const { data } = await apiClient.get('/api/agents/status');
    return data;
  },
  getInvestigationLogs: async (caseId) => {
    const { data } = await apiClient.get(`/api/agents/logs/${caseId}`);
    return data;
  },
};
