import apiClient from './api';

// Phase 3 Findora Detective chatbot API interface.
export const chatbotService = {
  sendMessage: async (message, history = []) => {
    const { data } = await apiClient.post('/api/chatbot/ask', {
      message,
      history,
    });
    return data;
  },
};
