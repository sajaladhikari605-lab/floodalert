import { useEffect, useRef, useState } from 'react'
import { RefreshCw, Send } from 'lucide-react'
import { chatService } from '../../services/chatService'
import { db } from '../../offline/db'
import useSocket from '../../hooks/useSocket'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/useLanguage'
import { synchronizeOfflineData } from '../../offline/syncQueue'
import {
  getOfflinePeerId,
  offlineChatService,
  supportsOfflineChat,
} from '../../services/offlineChatService'

const appendUniqueMessage = (messages, message) => {
  const duplicate = messages.some((item) => (
    (message._id && item._id === message._id)
    || (message.clientMessageId && item.clientMessageId === message.clientMessageId)
  ))
  return duplicate ? messages : [...messages, message]
}

const getSenderId = (message) => (
  typeof message.senderId === 'object' && message.senderId
    ? message.senderId._id
    : message.senderId
)

const getMessageTime = (message) => {
  const value = message.sentAt || message.createdAt
  const date = value ? new Date(value) : null
  return date && !Number.isNaN(date.getTime()) ? date : null
}

export default function ChatPage() {
  const { user } = useAuth()
  const { language } = useLanguage()
  const [conversation, setConversation] = useState(null)
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [ownMessageIds, setOwnMessageIds] = useState(() => new Set())
  const [error, setError] = useState('')
  const [usingCache, setUsingCache] = useState(false)
  const [roomLoading, setRoomLoading] = useState(true)
  const [messagesLoading, setMessagesLoading] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [online, setOnline] = useState(navigator.onLine)
  const [offlineState, setOfflineState] = useState('idle')
  const [nearbyPeers, setNearbyPeers] = useState([])
  const [peerId] = useState(getOfflinePeerId)
  const { socket, connected } = useSocket()
  const messageListRef = useRef(null)
  const conversationIdRef = useRef(null)

  useEffect(() => {
    if (!supportsOfflineChat) return undefined
    let active = true
    let listeners = []

    const onMessage = async ({ message } = {}) => {
      if (!message?.clientMessageId || message.conversationId !== conversationIdRef.current) return
      if (message.senderDeviceId === peerId) return
      const received = { ...message, syncStatus: 'received' }
      await db.chatMessages.put(received)
      setMessages((current) => appendUniqueMessage(current, received))
    }
    const onRoom = async ({ roomId, hostName } = {}) => {
      if (!roomId) return
      conversationIdRef.current = roomId
      const room = {
        _id: roomId,
        type: 'public',
        title: `Nearby chat · ${hostName || 'Community member'}`,
        offlineRoom: roomId.startsWith('offline-room-'),
        updatedAt: new Date().toISOString(),
      }
      await db.conversations.put(room)
      const cachedMessages = await db.chatMessages.where('conversationId').equals(roomId).toArray()
      setConversation(room)
      setMessages(cachedMessages)
      setMessagesLoading(false)
      setRoomLoading(false)
      setUsingCache(true)
      setError('')
    }

    Promise.all([
      offlineChatService.addListener('message', onMessage),
      offlineChatService.addListener('room', onRoom),
      offlineChatService.addListener('state', ({ state } = {}) => {
        if (active) setOfflineState(state || 'idle')
      }),
      offlineChatService.addListener('peers', ({ peers } = {}) => {
        if (active) setNearbyPeers(peers || [])
      }),
      offlineChatService.addListener('error', ({ message } = {}) => {
        if (active) setError(message || 'Nearby chat encountered an error.')
      }),
    ]).then((registered) => {
      if (!active) {
        registered.forEach((listener) => listener.remove())
        return
      }
      listeners = registered
    }).catch((listenerError) => {
      if (active) setError(listenerError.message || 'Nearby chat could not start.')
    })

    return () => {
      active = false
      listeners.forEach((listener) => listener.remove())
    }
  }, [peerId])

  useEffect(() => {
    const updateOnline = async () => {
      const isOnline = navigator.onLine
      setOnline(isOnline)
      if (!isOnline) return

      try {
        await synchronizeOfflineData()
        setMessages((current) => current.map((message) => (
          message.syncStatus === 'pending'
            ? { ...message, syncStatus: 'synced', deliveryStatus: 'synced' }
            : message
        )))
        setError('')
      } catch {
        setError('Saved messages are waiting for the server. Try refreshing when connectivity is stable.')
      }
      setRefreshKey((value) => value + 1)
    }
    window.addEventListener('online', updateOnline)
    window.addEventListener('offline', updateOnline)
    return () => {
      window.removeEventListener('online', updateOnline)
      window.removeEventListener('offline', updateOnline)
    }
  }, [])

  useEffect(() => {
    let active = true
    chatService.conversations({ limit: 1 }).then(async ({ data }) => {
      const next = (data.conversations || data.data || []).find((item) => item.type === 'public')
      if (!next) {
        if (active) {
          conversationIdRef.current = null
          setConversation(null)
          setMessages([])
          setMessagesLoading(false)
          setError('The shared emergency room was not returned. Try refreshing.')
        }
        return
      }
      if (active) {
        conversationIdRef.current = next._id
        setMessagesLoading(true)
        setConversation(next)
        setError('')
      }
      db.conversations.put(next).catch(() => {
        if (active) setError('Chat is connected, but this device could not save an offline copy.')
      })
      if (navigator.onLine) {
        synchronizeOfflineData().then(({ messages: syncedMessages }) => {
          if (active && syncedMessages) setRefreshKey((value) => value + 1)
        }).catch(() => {
          if (active) setError('Saved messages are waiting for the server. Try refreshing when connectivity is stable.')
        })
      }
    }).catch(async (requestError) => {
      const cached = await db.conversations.toArray()
      const publicRoom = cached.find((item) => item._id === conversationIdRef.current)
        || cached.find((item) => item.type === 'public' && item.offlineRoom)
        || cached.find((item) => item.type === 'public')
      if (!active) return
      conversationIdRef.current = publicRoom?._id || null
      setConversation(publicRoom || null)
      if (publicRoom) setMessagesLoading(true)
      else {
        setMessages([])
        setMessagesLoading(false)
      }
      setUsingCache(Boolean(publicRoom))
      if (publicRoom) {
        setError('Showing saved chat history. New messages will wait for a connection.')
      } else if (requestError.response?.status === 401) {
        setError('Chat could not connect. Try again.')
      } else {
        setError('Emergency chat could not connect. Try again when internet is available.')
      }
    }).finally(() => {
      if (active) setRoomLoading(false)
    })
    return () => { active = false }
  }, [refreshKey])

  useEffect(() => {
    if (!conversation?._id) {
      return undefined
    }
    let active = true
    if (!navigator.onLine || conversation._id.startsWith('offline-room-')) {
      db.chatMessages.where('conversationId').equals(conversation._id).toArray().then((cached) => {
        if (active) {
          setMessages(cached)
          setOwnMessageIds((previous) => new Set([
            ...previous,
            ...cached
              .filter((message) => (
                message.senderDeviceId === peerId
                || ['pending', 'failed'].includes(message.syncStatus)
              ))
              .map((message) => message.clientMessageId),
          ]))
          setMessagesLoading(false)
          setUsingCache(true)
        }
      }).catch(() => {
        if (active) {
          setMessagesLoading(false)
          setError('Saved chat messages could not be loaded from this device.')
        }
      })
      return () => { active = false }
    }
    chatService.messages(conversation._id, { limit: 100 }).then(async ({ data }) => {
      const remoteMessages = data.messages || data.data || []
      const remoteClientIds = new Set(remoteMessages.map((message) => message.clientMessageId))
      const localMessages = await db.chatMessages.where('conversationId').equals(conversation._id).toArray()
      const localOnlyMessages = localMessages.filter((message) => (
        message.syncStatus !== 'synced'
        && !remoteClientIds.has(message.clientMessageId)
      ))
      if (active) {
        setMessages([...remoteMessages, ...localOnlyMessages].sort((left, right) => (
          new Date(left.sentAt || left.createdAt) - new Date(right.sentAt || right.createdAt)
        )))
        setOwnMessageIds((previous) => new Set([
          ...previous,
          ...localMessages
            .filter((message) => (
              message.senderDeviceId === peerId
              || ['pending', 'failed'].includes(message.syncStatus)
            ))
            .map((message) => message.clientMessageId),
        ]))
        setUsingCache(false)
      }
    }).catch(async () => {
      const cached = await db.chatMessages.where('conversationId').equals(conversation._id).toArray()
      if (active) {
        setMessages(cached)
        conversationIdRef.current = conversation._id
        setOwnMessageIds((previous) => new Set([
          ...previous,
          ...cached
            .filter((message) => (
              message.senderDeviceId === peerId
              || ['pending', 'failed'].includes(message.syncStatus)
            ))
            .map((message) => message.clientMessageId),
        ]))
        setUsingCache(true)
        setError('Showing saved messages because current chat history could not be reached.')
      }
    }).finally(() => {
      if (active) setMessagesLoading(false)
    })
    return () => { active = false }
  }, [conversation?._id, connected, peerId, refreshKey])

  useEffect(() => {
    if (!socket) return undefined
    const onMessage = (payload) => {
      const message = payload?.message || payload?.chatMessage || payload
      if (message?.conversationId === conversation?._id) {
        setMessages((previous) => appendUniqueMessage(previous, message))
      }
    }
    socket.on('chat:message', onMessage)
    return () => socket.off('chat:message', onMessage)
  }, [socket, conversation?._id])

  useEffect(() => {
    const list = messageListRef.current
    if (list) list.scrollTop = list.scrollHeight
  }, [messages, messagesLoading])

  const send = async (event) => {
    event.preventDefault()
    if (!draft.trim() || !conversation?._id) return
    const sentAt = new Date().toISOString()
    const displayName = user?.userName || `Guest ${peerId.slice(0, 6)}`
    const message = {
      conversationId: conversation._id,
      clientMessageId: crypto.randomUUID(),
      messageType: 'text',
      messageContent: draft.trim(),
      senderDeviceId: peerId,
      senderId: { _id: user?.id || peerId, userName: displayName },
      ...(user?.id ? {} : { guestId: peerId, guestName: displayName }),
      createdAt: sentAt,
      sentAt,
    }

    if (!online || offlineState === 'connected' || conversation._id.startsWith('offline-room-')) {
      const pending = { ...message, syncStatus: 'pending', deliveryStatus: 'pending' }
      await db.chatMessages.put(pending)
      setOwnMessageIds((previous) => new Set(previous).add(message.clientMessageId))
      setMessages((previous) => appendUniqueMessage(previous, pending))
      setDraft('')
      if (offlineState === 'connected') {
        try {
          await offlineChatService.send(pending)
        } catch (sendError) {
          setError(`Message saved on this device, but not delivered nearby: ${sendError.message}`)
          return
        }
        setError('')
      } else {
        setError('Message saved on this device and will sync when connected.')
      }
      if (online) {
        synchronizeOfflineData().then(() => {
          setMessages((current) => current.map((item) => (
            item.clientMessageId === message.clientMessageId
              ? { ...item, syncStatus: 'synced', deliveryStatus: 'synced' }
              : item
          )))
        }).catch(() => {
          setError('Message is saved locally and will sync when the server is reachable.')
        })
      }
      return
    }

    try {
      const { conversationId, clientMessageId, messageType, messageContent } = message
      const { data } = await chatService.send({
        conversationId,
        clientMessageId,
        messageType,
        messageContent,
      })
      setOwnMessageIds((previous) => new Set(previous).add(message.clientMessageId))
      setMessages((previous) => appendUniqueMessage(previous, data.chatMessage))
      setDraft('')
      setError('')
    } catch (sendError) {
      if (sendError.response?.status && sendError.response.status < 500) {
        setError(sendError.response.data?.message || 'Message could not be sent.')
        return
      }
      const pending = { ...message, syncStatus: 'pending', deliveryStatus: 'pending' }
      await db.chatMessages.put(pending)
      setOwnMessageIds((previous) => new Set(previous).add(message.clientMessageId))
      setMessages((previous) => appendUniqueMessage(previous, pending))
      setDraft('')
      setError('Connection interrupted. Message saved on this device and will sync when possible.')
    }
  }

  const connectionLabel = connected ? 'Connected' : online ? 'Connecting…' : 'Offline'
  const isNepali = language === 'ne'
  const startNearbyChat = async () => {
    try {
      await offlineChatService.prepare()
      const roomId = conversation?._id && !conversation._id.startsWith('offline-room-')
        ? conversation._id
        : `offline-room-${crypto.randomUUID()}`
      await offlineChatService.startHost({
        roomId,
        peerId,
        displayName: user?.userName || `Guest ${peerId.slice(0, 6)}`,
      })
      const room = {
        _id: roomId,
        type: 'public',
        title: 'Nearby emergency chat',
        offlineRoom: roomId.startsWith('offline-room-'),
        updatedAt: new Date().toISOString(),
      }
      await db.conversations.put(room)
      conversationIdRef.current = roomId
      setConversation(room)
      setMessages(await db.chatMessages.where('conversationId').equals(roomId).toArray())
      setRoomLoading(false)
      setMessagesLoading(false)
      setError('')
    } catch (startError) {
      setError(startError.message || 'Could not start nearby chat.')
    }
  }
  const findNearbyChats = async () => {
    try {
      await offlineChatService.prepare()
      await offlineChatService.discover()
    } catch (discoverError) {
      setError(discoverError.message || 'Could not search for nearby chats.')
    }
  }
  const joinNearbyChat = async (deviceAddress) => {
    try {
      await offlineChatService.prepare()
      await offlineChatService.connect({
        deviceAddress,
        peerId,
        displayName: user?.userName || `Guest ${peerId.slice(0, 6)}`,
      })
    } catch (joinError) {
      setError(joinError.message || 'Could not join the nearby chat.')
    }
  }
  const stopNearbyChat = async () => {
    try {
      await offlineChatService.stop()
    } catch (stopError) {
      setError(stopError.message || 'Could not stop nearby chat.')
    }
  }
  const refreshChat = async () => {
    setRoomLoading(true)
    setMessagesLoading(true)
    setError('')
    setUsingCache(false)
    if (navigator.onLine) {
      try {
        await synchronizeOfflineData()
      } catch {
        setError('Saved messages could not sync yet. Keep the page open with internet access and refresh again.')
      }
    }
    setRefreshKey((value) => value + 1)
  }

  return (
    <div>
      <div className="chat-heading">
        <div>
          <h1 className="page-title">{isNepali ? 'आपतकालीन च्याट' : 'Emergency chat'}</h1>
          <p className="muted" style={{ margin: '4px 0 0' }}>
            {isNepali ? 'सबैका लागि एउटै साझा कोठा। सन्देश सबैले देख्न सक्छन्।' : 'One shared room for guests, signed-in users, and admins. Messages are visible to everyone.'}
          </p>
        </div>
        <div className="chat-heading-actions">
          <span className="badge" aria-live="polite" style={{ color: connected ? '#ace8c0' : '#ffd58f' }}>{connectionLabel}</span>
          <button className="btn btn-secondary chat-refresh-button" onClick={refreshChat} aria-label={isNepali ? 'च्याट ताजा गर्नुहोस्' : 'Refresh chat'}>
            <RefreshCw size={16} /> Refresh
          </button>
        </div>
      </div>
      {error && <div className={usingCache ? 'form-success' : 'form-error'} role={usingCache ? 'status' : 'alert'} style={{ margin: '12px 0' }}>{error}</div>}
      {supportsOfflineChat && (
        <section className="surface chat-offline-tools" aria-label="Nearby offline chat">
          <div>
            <strong>{isNepali ? 'नजिकका फोनसँग अफलाइन च्याट' : 'Nearby offline chat'}</strong>
            <p className="muted">
              {isNepali
                ? 'एउटा फोनले समूह सुरु गर्नुहोस्, अरूले नजिकका च्याट खोजेर जोडिनुहोस्। इन्टरनेट आवश्यक छैन।'
                : 'One phone starts a group; others find and join it. Nearby Android phones exchange messages over Wi-Fi Direct without internet.'}
            </p>
          </div>
          <div className="chat-offline-actions">
            <button className="btn btn-secondary" type="button" onClick={startNearbyChat}>
              {isNepali ? 'समूह सुरु गर्नुहोस्' : 'Start group'}
            </button>
            <button className="btn btn-secondary" type="button" onClick={findNearbyChats}>
              {isNepali ? 'नजिकका च्याट खोज्नुहोस्' : 'Find nearby chats'}
            </button>
            {offlineState !== 'idle' && offlineState !== 'stopped' && (
              <button className="btn btn-secondary" type="button" onClick={stopNearbyChat}>
                {isNepali ? 'बन्द गर्नुहोस्' : 'Stop'}
              </button>
            )}
          </div>
          {nearbyPeers.map((peer) => (
            <button
              className="btn btn-secondary chat-nearby-peer"
              key={peer.deviceAddress}
              type="button"
              disabled={offlineState === 'joining' || offlineState === 'connected'}
              onClick={() => joinNearbyChat(peer.deviceAddress)}
            >
              {isNepali ? 'जोडिनुहोस्' : 'Join'} · {peer.deviceName || peer.deviceAddress}
            </button>
          ))}
          <span className="muted" aria-live="polite">
            {offlineState === 'connected'
              ? (isNepali ? 'नजिकको समूहमा जोडिएको' : 'Connected to a nearby group')
              : offlineState === 'discovering'
                ? (isNepali ? 'नजिकका फोन खोज्दै…' : 'Searching for nearby phones…')
                : offlineState === 'joining' || offlineState === 'starting'
                  ? (isNepali ? 'जोडिँदै…' : 'Connecting…')
                  : ''}
          </span>
        </section>
      )}
      <section className="surface chat-panel" aria-label="Emergency chat messages">
        <div className="chat-message-list" ref={messageListRef} aria-live="polite">
          {(roomLoading || messagesLoading) && <div className="skeleton" style={{ height: 96 }} aria-label={isNepali ? 'च्याट लोड हुँदैछ' : 'Loading emergency chat'} />}
          {!roomLoading && !conversation && <div className="empty-state">{isNepali ? 'आपतकालीन च्याट अहिले उपलब्ध छैन। जडान जाँचेर फेरि प्रयास गर्नुहोस्।' : 'Emergency chat is unavailable right now. Check your connection and refresh.'}</div>}
          {!roomLoading && conversation && !messagesLoading && messages.length === 0 && <div className="empty-state">{isNepali ? 'अहिलेसम्म सन्देश छैन। छोटो स्थान र सुरक्षा जानकारी साझा गर्नुहोस्।' : 'No messages yet. Share a concise location and safety update.'}</div>}
          {messages.map((message, index) => {
            const senderId = getSenderId(message)?.toString()
            const isOwnMessage = message.syncStatus === 'pending'
              || (user?.id && senderId === user.id)
              || ownMessageIds.has(message.clientMessageId)
            const senderName = isOwnMessage
              ? (isNepali ? 'तपाईं' : 'You')
              : message.senderId?.userName
                || (message.guestName
                  ? `${isNepali ? 'अतिथि' : 'Guest'} · ${message.guestName}`
                  : (isNepali ? 'समुदाय सदस्य' : 'Community member'))
            const sentAt = getMessageTime(message)
            return (
              <article key={message._id || message.clientMessageId || index} className={`chat-message${isOwnMessage ? ' chat-message-own' : ''}`}>
                <div className="chat-message-meta">
                  <strong>{senderName}</strong>
                  {sentAt && <time dateTime={sentAt.toISOString()}>{sentAt.toLocaleString()}</time>}
                </div>
                <span className="chat-message-content">{message.messageContent}</span>
                {message.syncStatus === 'pending' && <div className="chat-message-pending">{isNepali ? 'सिङ्क हुन बाँकी' : 'Pending synchronization'}</div>}
                {message.syncStatus === 'failed' && <div className="chat-message-pending">{isNepali ? 'सन्देश पठाउन सकिएन — इन्टरनेट जाँच्नुहोस्।' : 'Could not send — check your connection and try again.'}</div>}
              </article>
            )
          })}
        </div>
        <form onSubmit={send} className="chat-composer">
          <input
            className="field"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={conversation ? (isNepali ? 'छोटो जानकारी लेख्नुहोस्…' : 'Write a concise update…') : (isNepali ? 'आपतकालीन च्याट उपलब्ध छैन' : 'Emergency chat unavailable')}
            disabled={!conversation || roomLoading}
            aria-label="Write a chat message"
            maxLength={5000}
          />
          <button className="btn btn-primary chat-send-button" disabled={!conversation || roomLoading || !draft.trim()} aria-label="Send message">
            <Send size={18} /> <span>{isNepali ? 'पठाउनुहोस्' : 'Send'}</span>
          </button>
        </form>
      </section>
    </div>
  )
}
