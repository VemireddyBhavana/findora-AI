import apiClient from './api';

export const notificationService = {
  listNotifications: async () => {
    const { data } = await apiClient.get('/api/notifications');
    return data;
  },
  markAsRead: async (notificationId) => {
    const { data } = await apiClient.patch(`/api/notifications/${notificationId}/read`);
    return data;
  },
  markAllAsRead: async () => {
    const { data } = await apiClient.patch('/api/notifications/read-all');
    return data;
  },
};
