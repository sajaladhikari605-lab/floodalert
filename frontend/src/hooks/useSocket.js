import { useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import { useAuth } from '../context/AuthContext'

export default function useSocket({ allowGuest = false } = {}) {
  const { token } = useAuth()
  const [connection, setConnection] = useState({ socket: null, connected: false })

  useEffect(() => {
    if (!token && !allowGuest) return
    const socket = io(import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000', {
      auth: token ? { token } : {},
      transports: ['websocket', 'polling'],
    })
    const handleConnect = () => setConnection({ socket, connected: true })
    const handleDisconnect = () => setConnection({ socket, connected: false })
    socket.on('connect', handleConnect)
    socket.on('disconnect', handleDisconnect)
    return () => {
      socket.off('connect', handleConnect)
      socket.off('disconnect', handleDisconnect)
      socket.disconnect()
    }
  }, [allowGuest, token])

  return connection
}
