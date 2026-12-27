import api from './api'

export const locationService = {
  list: (params = {}) => api.get('/locations', { params }),
  get: (locationId) => api.get(`/locations/${locationId}`),
  monitoringSummary: () => api.get('/monitoring'),
}
