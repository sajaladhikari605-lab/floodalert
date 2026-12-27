import api from './api'

export const reportService = {
  create: (data) => api.post('/reports', data),
  sync: (reports) => api.post('/reports/sync', { reports }),
}
