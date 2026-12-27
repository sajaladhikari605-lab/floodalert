import Dexie from 'dexie'

export const db = new Dexie('NepalFloodAlert')

db.version(1).stores({
  alerts: '_id, locationId, severity, status, updatedAt',
  instructions: 'key',
  reportQueue: 'clientReportId, status, createdAt',
  chatMessages: 'clientMessageId, conversationId, createdAt, syncStatus',
  conversations: '_id, updatedAt',
})
