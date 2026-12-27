import api from './api'

export const alertService = {
  list: (params = {}) => api.get('/alerts', { params }),
  active: (params = {}) => api.get('/alerts/active', { params }),
  byLocation: (locationId, params = {}) => api.get(`/alerts/location/${locationId}`, { params }),
  get: (alertId) => api.get(`/alerts/${alertId}`),
  instructions: () => api.get('/alerts/instructions'),
}
