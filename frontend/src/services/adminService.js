import api from './api'

export const adminService = {
  overview: () => api.get('/admin/overview'),
  users: (params = {}) => api.get('/admin/users', { params }),
  locations: (params = {}) => api.get('/admin/locations', { params }),
  createLocation: (data) => api.post('/admin/locations', data),
  updateLocation: (locationId, data) => api.put(`/admin/locations/${locationId}`, data),
  reports: (params = {}) => api.get('/admin/reports', { params }),
  reviewReport: (reportId, verificationStatus) => api.put(`/admin/reports/${reportId}/review`, { verificationStatus }),
  resolveSos: (reportId) => api.put(`/admin/reports/${reportId}/sos/resolve`, {}),
  readings: (params = {}) => api.get('/admin/readings', { params }),
  alerts: (params = {}) => api.get('/admin/alerts', { params }),
  createAlert: (data) => api.post('/admin/alerts', data),
  resolveAlert: (alertId, reason) => api.put(`/admin/alerts/${alertId}/resolve`, { reason }),
  correctAlert: (alertId, data) => api.put(`/admin/alerts/${alertId}/correction`, data),
  activity: (params = {}) => api.get('/admin/activity', { params }),
  notificationDeliveries: (params = {}) => api.get('/admin/notification-deliveries', { params }),
}
