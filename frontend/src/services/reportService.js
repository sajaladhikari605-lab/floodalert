import api from './api'

export const reportService = {
  create: (data) => api.post('/reports', data),
  sync: (reports) => api.post('/reports/sync', { reports }),
  startSos: (location) => api.post('/reports/sos', location),
  activeSos: () => api.get('/reports/sos/active'),
  updateSosLocation: (reportId, location) => api.put(`/reports/sos/${reportId}/location`, location),
  resolveSos: (reportId) => api.put(`/reports/sos/${reportId}/resolve`),
}
