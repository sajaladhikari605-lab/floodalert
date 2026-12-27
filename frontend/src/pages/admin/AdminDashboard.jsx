import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { adminService } from '../../services/adminService'
import { locationService } from '../../services/locationService'
import MonitoringStatus from '../../components/common/MonitoringStatus'

export default function AdminDashboard() {
  const [overview, setOverview] = useState(null)
  const [activity, setActivity] = useState([])
  const [monitoring, setMonitoring] = useState(null)
  const [monitoringError, setMonitoringError] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.allSettled([
      adminService.overview(),
      adminService.activity({ limit: 8 }),
      locationService.monitoringSummary(),
    ]).then(([overviewResult, activityResult, monitoringResult]) => {
      if (overviewResult.status === 'fulfilled') {
        setOverview(overviewResult.value.data.overview)
      } else {
        setError(overviewResult.reason.response?.data?.message || 'Unable to load administration overview')
      }
      if (activityResult.status === 'fulfilled') {
        setActivity(activityResult.value.data.data || activityResult.value.data.activity || [])
      }
      if (monitoringResult.status === 'fulfilled') {
        setMonitoring(monitoringResult.value.data)
      } else {
        setMonitoringError('Monitoring readiness could not be checked.')
      }
    })
  }, [])

  const cards = overview ? [
    ['Registered users', overview.totalUsers ?? overview.users],
    ['Monitored locations', overview.totalLocations ?? overview.locations],
    ['Active alerts', overview.activeAlerts],
    ['Critical alerts', overview.criticalAlerts],
    ['Incoming reports', overview.incomingReports ?? overview.pendingReports],
  ] : []

  return (
    <div>
      <div className="label">Administration</div><h1 className="page-title" style={{ margin: '7px 0 18px' }}>System overview</h1>
      {error && <div className="form-error">{error}</div>}
      {cards.length === 0 && !error && <div className="skeleton" style={{ height: 140 }} />}
      <MonitoringStatus status={monitoring} error={monitoringError} loading={!monitoring && !monitoringError} />
      {monitoring && !monitoring.isLive && (
        <div className="surface" style={{ padding: 16, marginBottom: 14 }}>
          <strong>To enable real monitoring</strong>
          <p className="muted">Add verified river sites with trusted coordinates and thresholds, then configure an approved external data provider and collection interval on the backend. Do not use simulation readings for public warnings.</p>
          <Link className="btn btn-secondary" to="/admin/locations">Review monitored sites</Link>
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,minmax(0,1fr))', gap: 10 }}>
        {cards.map(([label, value]) => <div className="surface" key={label} style={{ padding: 14 }}><div className="label">{label}</div><strong style={{ display: 'block', marginTop: 10, fontSize: '1.45rem' }}>{value ?? 0}</strong></div>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginTop: 14 }}>
        <section className="surface" style={{ padding: 18 }}><h2 style={{ marginTop: 0 }}>Management</h2><div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <Link className="btn btn-secondary" to="/admin/locations">Locations</Link><Link className="btn btn-secondary" to="/admin/reports">Reports</Link><Link className="btn btn-secondary" to="/admin/users">Users</Link><Link className="btn btn-secondary" to="/admin/alerts">Alerts</Link>
        </div></section>
        <section className="surface" style={{ padding: 18 }}><h2 style={{ marginTop: 0 }}>Recent activity</h2>{activity.length === 0 ? <p className="muted">No recent activity returned.</p> : activity.map((item, index) => <div key={item._id || index} style={{ borderTop: '1px solid var(--border)', padding: '9px 0' }}><strong>{item.action || item.eventType || 'System activity'}</strong><div className="muted" style={{ fontSize: '.78rem' }}>{item.createdAt ? new Date(item.createdAt).toLocaleString() : ''}</div></div>)}</section>
      </div>
      <style>{`@media (max-width: 1100px) { main > div > div:nth-of-type(2) { grid-template-columns: repeat(3,minmax(0,1fr)) !important; } } @media (max-width: 700px) { main > div > div:nth-of-type(2), main > div > div:nth-of-type(3) { grid-template-columns: 1fr !important; } }`}</style>
    </div>
  )
}
