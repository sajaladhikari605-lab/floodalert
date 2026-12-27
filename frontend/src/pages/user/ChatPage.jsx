import { useEffect, useRef, useState } from 'react'
import { RefreshCw, Send } from 'lucide-react'
import { chatService } from '../../services/chatService'
import { db } from '../../offline/db'
import useSocket from '../../hooks/useSocket'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/useLanguage'
import { synchronizeOfflineData } from '../../offline/syncQueue'

const GUEST_ID_KEY = 'flood_guest_chat_id'
const GUEST_NAME_KEY = 'flood_guest_chat_name'

const getGuestId = () => {
  const storedId = localStorage.getItem(GUEST_ID_KEY)
  if (storedId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(storedId)) {
    return storedId
  }
  const guestId = crypto.randomUUID()
  localStorage.setItem(GUEST_ID_KEY, guestId)
  return guestId
}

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
  const [guestId] = useState(getGuestId)
  const [ownMessageIds, setOwnMessageIds] = useState(() => new Set())
  const [guestName, setGuestName] = useState(() => localStorage.getItem(GUEST_NAME_KEY) || '')
  const [error, setError] = useState('')
  const [usingCache, setUsingCache] = useState(false)
  const [roomLoading, setRoomLoading] = useState(true)
  const [messagesLoading, setMessagesLoading] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [online, setOnline] = useState(navigator.onLine)
  const { socket, connected } = useSocket({ allowGuest: true })
  const messageListRef = useRef(null)

  useEffect(() => {
    const trimmedName = guestName.trim()
    if (trimmedName) localStorage.setItem(GUEST_NAME_KEY, trimmedName)
    else localStorage.removeItem(GUEST_NAME_KEY)
  }, [guestName])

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
          setConversation(null)
          setMessages([])
          setMessagesLoading(false)
          setError('The shared emergency room was not returned. Try refreshing.')
        }
        return
      }
      if (active) {
        setMessagesLoading(true)
        setConversation(next)
        setError('')
      }
      db.conversations.put(next).catch(() => {
        if (active) setError('Chat is connected, but this device could not save an offline copy.')
      })
    }).catch(async (requestError) => {
      const cached = await db.conversations.toArray()
      const publicRoom = cached.find((item) => item.type === 'public')
      if (!active) return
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
    chatService.messages(conversation._id, { limit: 100 }).then(async ({ data }) => {
      const remoteMessages = data.messages || data.data || []
      const remoteClientIds = new Set(remoteMessages.map((message) => message.clientMessageId))
      const localMessages = await db.chatMessages.where('conversationId').equals(conversation._id).toArray()
      const unsyncedMessages = localMessages.filter((message) => (
        ['pending', 'failed'].includes(message.syncStatus)
        && !remoteClientIds.has(message.clientMessageId)
      ))
      if (active) {
        setMessages([...remoteMessages, ...unsyncedMessages].sort((left, right) => (
          new Date(left.sentAt || left.createdAt) - new Date(right.sentAt || right.createdAt)
        )))
        setOwnMessageIds((previous) => new Set([
          ...previous,
          ...localMessages
            .filter((message) => message.guestId === guestId)
            .map((message) => message.clientMessageId),
        ]))
        setUsingCache(false)
      }
    }).catch(async () => {
      const cached = await db.chatMessages.where('conversationId').equals(conversation._id).toArray()
      if (active) {
        setMessages(cached)
        setOwnMessageIds((previous) => new Set([
          ...previous,
          ...cached
            .filter((message) => message.guestId === guestId)
            .map((message) => message.clientMessageId),
        ]))
        setUsingCache(true)
        setError('Showing saved messages because current chat history could not be reached.')
      }
    }).finally(() => {
      if (active) setMessagesLoading(false)
    })
    return () => { active = false }
  }, [conversation?._id, connected, guestId, refreshKey])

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
    const message = {
      conversationId: conversation._id,
      clientMessageId: crypto.randomUUID(),
      messageType: 'text',
      messageContent: draft.trim(),
      guestId,
      guestName: guestName.trim() || 'Guest',
    }
    if (!online) {
      const pending = { ...message, syncStatus: 'pending', createdAt: new Date().toISOString(), deliveryStatus: 'pending' }
      await db.chatMessages.put(pending)
      setOwnMessageIds((previous) => new Set(previous).add(message.clientMessageId))
      setMessages((previous) => appendUniqueMessage(previous, pending))
      setDraft('')
      setError('Message saved on this device and will sync when connected.')
      return
    }

    try {
      const { data } = await chatService.send(message)
      setOwnMessageIds((previous) => new Set(previous).add(message.clientMessageId))
      setMessages((previous) => appendUniqueMessage(previous, data.chatMessage))
      setDraft('')
      setError('')
    } catch (sendError) {
      if (sendError.response?.status && sendError.response.status < 500) {
        setError(sendError.response.data?.message || 'Message could not be sent.')
        return
      }
      const pending = { ...message, syncStatus: 'pending', createdAt: new Date().toISOString(), deliveryStatus: 'pending' }
      await db.chatMessages.put(pending)
      setOwnMessageIds((previous) => new Set(previous).add(message.clientMessageId))
      setMessages((previous) => appendUniqueMessage(previous, pending))
      setDraft('')
      setError('Connection interrupted. Message saved on this device and will sync when possible.')
    }
  }

  const connectionLabel = connected ? 'Connected' : online ? 'Connecting…' : 'Offline'
  const isNepali = language === 'ne'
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
      {!user && <div className="surface" style={{ marginTop: 12, padding: 12 }}>
        <label style={{ display: 'grid', gap: 6, maxWidth: 360 }}>
          <span className="label">{isNepali ? 'देखिने नाम (वैकल्पिक)' : 'Display name (optional)'}</span>
          <input
            className="field"
            value={guestName}
            onChange={(event) => setGuestName(event.target.value.slice(0, 40))}
            placeholder={isNepali ? 'अतिथि' : 'Guest'}
            maxLength={40}
            autoComplete="nickname"
          />
        </label>
        <p className="muted" style={{ margin: '8px 0 0', fontSize: '.85rem' }}>
          {isNepali ? 'आफ्नो फोन नम्बर, ठेगाना वा अन्य निजी विवरण साझा नगर्नुहोस्।' : 'Do not share phone numbers, addresses, or other private information in this public room.'}
        </p>
      </div>}
      {error && <div className={usingCache ? 'form-success' : 'form-error'} role={usingCache ? 'status' : 'alert'} style={{ margin: '12px 0' }}>{error}</div>}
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
