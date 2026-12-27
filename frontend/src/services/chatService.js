import api from './api'

export const chatService = {
  conversations: (params = {}) => api.get('/chat/conversations', { params }),
  messages: (conversationId, params = {}) => api.get(`/chat/${conversationId}/messages`, { params }),
  send: (data) => api.post('/chat/send', data),
  sync: (messages) => api.post('/chat/sync', { messages }),
}
