import api from './api'

export const notificationService = {
  subscriptions: () => api.get('/notifications/locations'),
  subscribe: (locationId, data) => api.put(`/notifications/locations/${locationId}`, data),
  unsubscribe: (locationId) => api.delete(`/notifications/locations/${locationId}`),
}
