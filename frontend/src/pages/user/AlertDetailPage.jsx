import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { alertService } from '../../services/alertService'
import AlertBadge from '../../components/common/AlertBadge'
import { formatAlertLocationName } from '../../utils/alertPresentation'

export default function AlertDetailPage() {
  const { alertId } = useParams()
  const [alert, setAlert] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    alertService.get(alertId).then(({ data }) => setAlert(data.alert)).catch((err) => setError(err.response?.data?.message || 'Unable to load this alert'))
  }, [alertId])

  if (error) return <div className="form-error">{error}</div>
  if (!alert) return <div className="skeleton" style={{ height: 300 }} />

  return (
    <div style={{ maxWidth: 860 }}>
      <Link to="/alerts" style={{ color: '#35baf2', textDecoration: 'none' }}>← Back to alerts</Link>
      <article className="surface" style={{ marginTop: 14, padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}><div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}><AlertBadge severity={alert.severity} /><span className="badge">{alert.source === 'admin' ? 'Administrator-issued' : 'Automated monitoring'}</span></div><span className="badge badge-low">{alert.status}</span></div>
        <h1 className="page-title" style={{ margin: '14px 0 8px' }}>{alert.title}</h1>
        <p className="muted">{formatAlertLocationName(alert.location)} · {alert.location?.district || ''} · {alert.location?.province || ''}</p>
        <p style={{ lineHeight: 1.75 }}>{alert.description}</p>
        {alert.source === 'admin' && <p className="muted" role="note">This notice was published by a site administrator; it is not an official government warning. Follow local authority instructions.</p>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 12, marginTop: 18 }}>
          <div className="surface" style={{ padding: 14 }}><div className="label">Generated</div><strong>{alert.generatedAt ? new Date(alert.generatedAt).toLocaleString() : 'Unavailable'}</strong></div>
          <div className="surface" style={{ padding: 14 }}><div className="label">Last updated</div><strong>{alert.updatedAt ? new Date(alert.updatedAt).toLocaleString() : 'Unavailable'}</strong></div>
        </div>
        {alert.safetyInstructions?.length > 0 && <div style={{ marginTop: 20 }}><h2>Safety instructions</h2><ul>{alert.safetyInstructions.map((item, index) => <li key={index} style={{ marginBottom: 8 }}>{item}</li>)}</ul></div>}
        {alert.dataSource && <p className="muted">Data source: {alert.dataSource}</p>}
      </article>
    </div>
  )
}
