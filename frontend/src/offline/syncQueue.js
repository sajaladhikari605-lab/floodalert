import { db } from './db'
import { reportService } from '../services/reportService'
import { chatService } from '../services/chatService'
import { getOfflinePeerId } from '../services/offlineChatService'

const assertEveryItemSynced = (items, results, idField, itemType) => {
  if (!Array.isArray(results)) {
    throw new Error(`The server returned no ${itemType} synchronization results.`)
  }
  const resultById = new Map(results.map((result) => [result[idField], result]))
  for (const item of items) {
    const result = resultById.get(item[idField])
    if (!result || !['created', 'duplicate'].includes(result.status)) {
      throw new Error(`A queued ${itemType} could not be synchronized: ${result?.reason || result?.status || 'missing result'}.`)
    }
  }
}

export async function synchronizeOfflineData() {
  if (!navigator.onLine) throw new Error('Offline')

  const reportItems = await db.reportQueue.where('status').equals('pending').toArray()
  if (reportItems.length) {
    const reports = reportItems.map((report) => ({
      clientReportId: report.clientReportId,
      location: report.location,
      description: report.description,
      reportType: report.reportType,
    }))
    const { data } = await reportService.sync(reports)
    assertEveryItemSynced(reportItems, data.results, 'clientReportId', 'report')
    await Promise.all(reportItems.map((report) => (
      db.reportQueue.update(report.clientReportId, { status: 'synced' })
    )))
  }

  const chatItems = (await db.chatMessages.where('syncStatus').equals('pending').toArray())
    .filter((message) => !message.senderDeviceId || message.senderDeviceId === getOfflinePeerId())
  if (chatItems.length) {
    const offlineRoomIds = [...new Set(chatItems
      .map((message) => message.conversationId)
      .filter((conversationId) => conversationId.startsWith('offline-room-')))]
    if (offlineRoomIds.length) {
      const { data: conversationData } = await chatService.conversations({ limit: 1 })
      const publicRoom = (conversationData.conversations || conversationData.data || [])
        .find((conversation) => conversation.type === 'public')
      if (!publicRoom?._id) throw new Error('The shared chat room is not available for offline-message synchronization.')
      await Promise.all(offlineRoomIds.map((roomId) => (
        db.chatMessages.where('conversationId').equals(roomId).modify({ conversationId: publicRoom._id })
      )))
      chatItems.forEach((message) => {
        if (offlineRoomIds.includes(message.conversationId)) message.conversationId = publicRoom._id
      })
    }
    const messages = chatItems.map((message) => ({
      conversationId: message.conversationId,
      clientMessageId: message.clientMessageId,
      messageType: message.messageType,
      messageContent: message.messageContent,
      ...(message.guestId ? { guestId: message.guestId } : {}),
      ...(message.guestName ? { guestName: message.guestName } : {}),
    }))
    const { data } = await chatService.sync(messages)
    assertEveryItemSynced(chatItems, data.results, 'clientMessageId', 'chat message')
    await Promise.all(chatItems.map((message) => (
      db.chatMessages.update(message.clientMessageId, { syncStatus: 'synced' })
    )))
  }

  localStorage.setItem('flood_last_sync', new Date().toISOString())
  return { reports: reportItems.length, messages: chatItems.length }
}
