import { useEffect, useState } from 'react'
import { Bell, Radio } from 'lucide-react'
import { locationService } from '../../services/locationService'
import { notificationService } from '../../services/notificationService'
import useSocket from '../../hooks/useSocket'
import MonitoringStatus from '../../components/common/MonitoringStatus'

export default function NotificationsPage() {
  const [locations, setLocations] = useState([])
  const [subscriptions, setSubscriptions] = useState([])
  const [events, setEvents] = useState([])
  const [message, setMessage] = useState('')
  const [monitoring, setMonitoring] = useState(null)
  const [loading, setLoading] = useState(true)
  const { socket, connected } = useSocket()

  useEffect(() => {
    Promise.allSettled([
      locationService.list({ limit: 100, monitored: true }),
      notificationService.subscriptions(),
      locationService.monitoringSummary(),
    ]).then(([locationResult, subscriptionResult, monitoringResult]) => {
      if (locationResult.status === 'fulfilled') {
        setLocations(locationResult.value.data.data || [])
      } else {
        setMessage('Monitored sites could not be loaded.')
      }
      if (subscriptionResult.status === 'fulfilled') {
        const data = subscriptionResult.value.data
        setSubscriptions(data.subscriptions || data.data || [])
      } else {
        setMessage('Notification preferences could not be loaded.')
      }
      if (monitoringResult.status === 'fulfilled') setMonitoring(monitoringResult.value.data)
    }).finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (!socket) return
    const onAlert = (payload) => setEvents((previous) => [{
      id: crypto.randomUUID(),
      title: payload.title || 'Flood alert update',
      time: payload.updatedAt || payload.generatedAt || new Date().toISOString(),
      read: false,
    }, ...previous])
    const eventNames = ['alert:created', 'alert:updated', 'alert:resolved', 'alert:expired']
    eventNames.forEach((eventName) => socket.on(eventName, onAlert))
    return () => eventNames.forEach((eventName) => socket.off(eventName, onAlert))
  }, [socket])

  const toggle = async (location) => {
    const subscribed = subscriptions.some((item) => item.locationId === location._id)
    try {
      if (subscribed) await notificationService.unsubscribe(location._id)
      else await notificationService.subscribe(location._id, { enabled: true, channels: ['in_app'] })
      setSubscriptions(subscribed ? subscriptions.filter((item) => item.locationId !== location._id) : [...subscriptions, { locationId: location._id }])
      if (socket) socket.emit(subscribed ? 'location:unsubscribe' : 'location:subscribe', { locationId: location._id })
    } catch (err) { setMessage(err.response?.data?.message || 'Unable to update subscription') }
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}><div><div className="label">Real-time updates</div><h1 className="page-title" style={{ marginTop: 7 }}>Notifications</h1></div><span className="badge" style={{ color: connected ? '#ace8c0' : '#ffd58f', background: connected ? 'rgba(54,170,96,.14)' : 'rgba(224,178,42,.12)' }}>{connected ? 'Socket connected' : 'Socket disconnected'}</span></div>
      {message && <div className="form-error" style={{ marginTop: 14 }}>{message}</div>}
      <MonitoringStatus status={monitoring} loading={loading} />
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(260px,.55fr)', gap: 16, marginTop: 18 }}>
        <section className="surface" style={{ padding: 18 }}><h2 style={{ marginTop: 0 }}>Recent events</h2>{events.length === 0 ? <div className="empty-state"><Radio size={20} /> No real-time events received during this session.</div> : events.map((event) => <div key={event.id} style={{ display: 'flex', gap: 10, borderTop: '1px solid var(--border)', padding: '12px 0' }}><Bell size={18} color="#35baf2" /><div><strong>{event.title}</strong><div className="muted" style={{ fontSize: '.78rem' }}>{new Date(event.time).toLocaleString()}</div></div></div>)}</section>
        <section className="surface" style={{ padding: 18 }}><h2 style={{ marginTop: 0 }}>Location subscriptions</h2>{loading ? <div className="skeleton" style={{ height: 100 }} /> : locations.length === 0 ? <p className="muted">No monitored sites are configured, so there are no location alerts to subscribe to.</p> : locations.map((location) => { const subscribed = subscriptions.some((item) => item.locationId === location._id); return <div key={location._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, borderTop: '1px solid var(--border)', padding: '10px 0' }}><span>{location.locationName}</span><button className={`btn ${subscribed ? 'btn-primary' : 'btn-secondary'}`} style={{ minHeight: 34 }} onClick={() => toggle(location)}>{subscribed ? 'Subscribed' : 'Subscribe'}</button></div> })}</section>
      </div>
      <style>{`@media (max-width: 900px) { main > div > div:last-child { grid-template-columns: 1fr !important; } }`}</style>
    </div>
  )
}
