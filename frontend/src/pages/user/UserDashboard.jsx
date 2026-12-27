import { Bell, Droplets, MapPin, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { alertService } from '../../services/alertService'
import { locationService } from '../../services/locationService'
import { db } from '../../offline/db'
import AlertBadge from '../../components/common/AlertBadge'
import MonitoringStatus from '../../components/common/MonitoringStatus'

export default function UserDashboard() {
  const { user } = useAuth()
  const [alerts, setAlerts] = useState([])
  const [locations, setLocations] = useState([])
  const [monitoring, setMonitoring] = useState(null)
  const [monitoringError, setMonitoringError] = useState('')
  const [cached, setCached] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const monitoringLabel = monitoring?.status === 'simulation'
    ? 'Demo'
    : monitoring?.isLive
      ? 'Live'
      : 'Unavailable'

  useEffect(() => {
    Promise.allSettled([
      alertService.active({ limit: 5 }),
      locationService.list({ limit: 20, monitored: true }),
      locationService.monitoringSummary(),
    ]).then(async ([alertResult, locationResult, monitoringResult]) => {
      if (alertResult.status === 'fulfilled') {
        const nextAlerts = alertResult.value.data.data || []
        setAlerts(nextAlerts)
        await db.alerts.clear()
        await db.alerts.bulkPut(nextAlerts)
      } else {
        setCached(true)
        setAlerts(await db.alerts.toArray())
      }
      if (locationResult.status === 'fulfilled') {
        setLocations(locationResult.value.data.data || [])
      }
      if (monitoringResult.status === 'fulfilled') {
        setMonitoring(monitoringResult.value.data)
      } else {
        setMonitoringError('Live monitoring status could not be checked.')
      }
    }).catch((error) => {
      setLoadError(error.message || 'Unable to load dashboard data or offline cache.')
    }).finally(() => setLoading(false))
  }, [])

  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <div className="label">Personal overview</div>
        <h1 className="page-title" style={{ marginTop: 7 }}>Welcome, {user?.userName}</h1>
        {cached && <p style={{ color: '#ffd58f' }} role="status">Showing cached information. This may be outdated and is not live.</p>}
        {loadError && <p className="form-error" role="alert">{loadError}</p>}
      </div>
      <MonitoringStatus status={monitoring} loading={loading} error={monitoringError} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 12, marginBottom: 16 }}>
        {[
          [TriangleAlert, 'Active alerts', alerts.length, '/alerts'],
          [MapPin, 'Monitored locations', locations.length, '/map'],
          [Droplets, 'Live readings', monitoring?.freshLocationsCount ?? 'Unavailable', '/monitoring'],
          [Bell, 'Notifications', 'Manage subscriptions', '/notifications'],
        ].map(([Icon, label, value, path]) => <Link className="surface surface-hover" to={path} key={label} style={{ padding: 16, textDecoration: 'none', color: 'inherit' }}><div style={{ display: 'flex', justifyContent: 'space-between', color: '#35baf2' }}><Icon size={18} /><span className="label">{monitoringLabel}</span></div><strong style={{ display: 'block', marginTop: 12, fontSize: typeof value === 'string' ? '.9rem' : '1.35rem' }}>{value}</strong><span className="muted" style={{ fontSize: '.82rem' }}>{label}</span></Link>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.4fr) minmax(260px,.6fr)', gap: 16 }}>
        <section className="surface" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h2 style={{ margin: 0 }}>Latest flood alerts</h2><Link to="/alerts" style={{ color: '#35baf2' }}>View all</Link></div>
          {loading ? <div className="skeleton" style={{ height: 180, marginTop: 14 }} /> : alerts.length === 0 ? <div className="empty-state" role="status" style={{ marginTop: 14 }}>{monitoring?.isLive ? 'No active alerts were returned from current monitoring data.' : 'Current flood risk cannot be verified. Follow local authorities; this is not an all-clear.'}</div> : <div style={{ display: 'grid', marginTop: 10 }}>{alerts.map((alert) => <Link key={alert._id} to={`/alerts/${alert._id}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, borderTop: '1px solid var(--border)', padding: '13px 0', color: 'inherit', textDecoration: 'none' }}><div><strong>{alert.title}</strong><div className="muted" style={{ fontSize: '.82rem', marginTop: 4 }}>{alert.location?.locationName || 'Monitored location'}</div></div><AlertBadge severity={alert.severity} /></Link>)}</div>}
        </section>
        <section className="surface" style={{ padding: 18 }}>
          <h2 style={{ marginTop: 0 }}>Emergency information</h2>
          <p className="muted" style={{ lineHeight: 1.7 }}>Move to higher ground, avoid walking or driving through floodwater, and follow instructions from local authorities.</p>
          <Link className="btn btn-primary" to="/report" style={{ marginTop: 12 }}>Report flooding</Link>
        </section>
      </div>
      <style>{`@media (max-width: 900px) { main > div > div:nth-of-type(2) { grid-template-columns: repeat(2,minmax(0,1fr)) !important; } main > div > div:nth-of-type(3) { grid-template-columns: 1fr !important; } } @media (max-width: 560px) { main > div > div:nth-of-type(2) { grid-template-columns: 1fr !important; } }`}</style>
    </div>
  )
}
