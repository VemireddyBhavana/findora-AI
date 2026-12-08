import apiClient from './api';

export const chatbotService = {
  sendMessage: async (message, history = []) => {
    const { data } = await apiClient.post('/api/ai/chat', {
      message,
      history,
    });
    return data;
  },
};
