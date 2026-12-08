import axios from 'axios';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim() || 'http://localhost:8000';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const systemApi = {
  getRoot: async () => {
    const { data } = await apiClient.get('/');
    return data;
  },
  getHealth: async () => {
    const { data } = await apiClient.get('/api/health');
    return data;
  },
  getAiStatus: async () => {
    const { data } = await apiClient.get('/api/ai/status');
    return data;
  },
};

export { API_BASE_URL };
export default apiClient;
