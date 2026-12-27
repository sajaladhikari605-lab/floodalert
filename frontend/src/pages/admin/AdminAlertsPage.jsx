import { useCallback, useEffect, useState } from 'react'
import { adminService } from '../../services/adminService'
import AlertBadge from '../../components/common/AlertBadge'
import { formatAlertLocationName } from '../../utils/alertPresentation'

const initialForm = {
  locationId: '',
  title: '',
  description: '',
  severity: 'high',
  expiresInHours: '6',
  safetyInstructions: '',
}

const errorMessage = (error, fallback) => (
  error.response?.data?.message || error.message || fallback
)

const fetchAdminAlertsData = () => Promise.allSettled([
  adminService.alerts({ limit: 100 }),
  adminService.locations({ limit: 100 }),
])

export default function AdminAlertsPage() {
  const [alerts, setAlerts] = useState([])
  const [locations, setLocations] = useState([])
  const [form, setForm] = useState(initialForm)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [resolvingId, setResolvingId] = useState('')
  const [resolutionReason, setResolutionReason] = useState('')

  const applyLoadedData = useCallback(([alertsResult, locationsResult]) => {
    const errors = []
    if (alertsResult.status === 'fulfilled') {
      setAlerts(alertsResult.value.data.data || [])
    } else {
      errors.push(errorMessage(alertsResult.reason, 'Unable to load published alerts'))
    }
    if (locationsResult.status === 'fulfilled') {
      setLocations(locationsResult.value.data.data || [])
    } else {
      errors.push(errorMessage(locationsResult.reason, 'Unable to load locations'))
    }
    setError(errors.join(' '))
    setLoading(false)
  }, [])

  const loadData = useCallback(async () => {
    applyLoadedData(await fetchAdminAlertsData())
  }, [applyLoadedData])

  useEffect(() => {
    let active = true
    fetchAdminAlertsData().then((results) => {
      if (active) applyLoadedData(results)
    })
    return () => { active = false }
  }, [applyLoadedData])

  const updateField = (event) => {
    const { name, value } = event.target
    setForm((previous) => ({ ...previous, [name]: value }))
  }

  const publishAlert = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    setSubmitting(true)
    const safetyInstructions = form.safetyInstructions
      .split(/\r?\n/)
      .map((instruction) => instruction.trim())
      .filter(Boolean)

    try {
      await adminService.createAlert({
        locationId: form.locationId,
        title: form.title,
        description: form.description,
        severity: form.severity,
        expiresInHours: Number(form.expiresInHours),
        ...(safetyInstructions.length ? { safetyInstructions } : {}),
      })
      setForm((previous) => ({ ...previous, title: '', description: '', safetyInstructions: '' }))
      setSuccess('Alert published to the public feed. Configured email and push notifications are also attempted for subscribers to this location.')
      setLoading(true)
      await loadData()
    } catch (requestError) {
      setError(errorMessage(requestError, 'Unable to publish this alert'))
    } finally {
      setSubmitting(false)
    }
  }

  const resolveAlert = async (event, alertId) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    try {
      await adminService.resolveAlert(alertId, resolutionReason)
      setResolvingId('')
      setResolutionReason('')
      setSuccess('Alert resolved and removed from the active warnings.')
      setLoading(true)
      await loadData()
    } catch (requestError) {
      setError(errorMessage(requestError, 'Unable to resolve this alert'))
    }
  }

  return (
    <div>
      <div className="label">Administration</div>
      <h1 className="page-title" style={{ margin: '7px 0 18px' }}>Flood alerts</h1>
      <p className="muted">Publish a location-specific warning for the public. Alerts are not generated from the Narayani sample readings.</p>
      {error && <div className="form-error" role="alert">{error}</div>}
      {success && <div className="form-success" role="status">{success}</div>}

      <div className="admin-alert-grid">
        <section className="surface" style={{ padding: 18 }}>
          <h2 style={{ marginTop: 0 }}>Publish a flood warning</h2>
          <p className="muted">Confirm the situation using a trusted source or direct local report before publishing. This app is not an official warning service. Publishing makes the alert public and triggers configured notices for location subscribers.</p>
          <form onSubmit={publishAlert} style={{ display: 'grid', gap: 12 }}>
            <label>
              <span className="label">Location</span>
              <select className="field" name="locationId" value={form.locationId} onChange={updateField} required>
                <option value="">Choose a location</option>
                {locations.map((location) => (
                  <option key={location._id} value={location._id}>
                    [formatAlertLocationName(location), location.district, location.province].filter(Boolean).join(' · ')
                  </option>
                ))}
              </select>
              {locations.length === 0 && !loading && <span className="muted">Add a location before publishing an alert.</span>}
            </label>
            <label>
              <span className="label">Severity</span>
              <select className="field" name="severity" value={form.severity} onChange={updateField} required>
                {['low', 'moderate', 'high', 'critical'].map((severity) => (
                  <option key={severity} value={severity}>{severity[0].toUpperCase() + severity.slice(1)}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="label">Alert title</span>
              <input className="field" name="title" value={form.title} onChange={updateField} minLength={2} maxLength={160} required />
            </label>
            <label>
              <span className="label">What is happening?</span>
              <textarea className="field" name="description" value={form.description} onChange={updateField} minLength={10} maxLength={2000} rows={4} required />
            </label>
            <label>
              <span className="label">Safety instructions, one per line</span>
              <textarea className="field" name="safetyInstructions" value={form.safetyInstructions} onChange={updateField} maxLength={5000} rows={3} placeholder="Optional. General safety guidance is included if left blank." />
            </label>
            <label>
              <span className="label">Alert duration</span>
              <select className="field" name="expiresInHours" value={form.expiresInHours} onChange={updateField} required>
                {[1, 3, 6, 12, 24, 48, 72].map((hours) => (
                  <option key={hours} value={hours}>{hours} {hours === 1 ? 'hour' : 'hours'}</option>
                ))}
              </select>
            </label>
            <button className="btn btn-primary" type="submit" disabled={submitting || loading || locations.length === 0} style={{ width: 'fit-content' }}>
              {submitting ? 'Publishing…' : 'Publish alert'}
            </button>
          </form>
        </section>

        <section>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
            <h2 style={{ margin: 0 }}>Published alerts</h2>
            <button className="btn btn-secondary" type="button" onClick={() => { setLoading(true); loadData() }} disabled={loading} style={{ width: 'auto' }}>Refresh</button>
          </div>
          {loading ? <div className="skeleton" style={{ height: 180 }} /> : alerts.length === 0 ? (
            <div className="empty-state">No flood alerts have been published.</div>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {alerts.map((alert) => {
                const location = alert.location || alert.locationId
                return (
                  <article className="surface" key={alert._id} style={{ padding: 16 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <AlertBadge severity={alert.severity} />
                      <span className="badge">{alert.source === 'admin' ? 'Admin-issued' : 'Automated'}</span>
                      <span className="badge badge-low">{alert.status}</span>
                    </div>
                    <h3 style={{ margin: '10px 0 5px' }}>{alert.title}</h3>
                    <div className="muted">{formatAlertLocationName(location)}{location?.district ? ` · ${location.district}` : ''}</div>
                    <p className="muted" style={{ lineHeight: 1.55 }}>{alert.description}</p>
                    <small className="muted">Expires {new Date(alert.expiresAt).toLocaleString()}</small>
                    {alert.status === 'active' && (
                      resolvingId === alert._id ? (
                        <form onSubmit={(event) => resolveAlert(event, alert._id)} style={{ display: 'grid', gap: 8, marginTop: 12 }}>
                          <label>
                            <span className="label">Reason for resolving</span>
                            <input className="field" value={resolutionReason} onChange={(event) => setResolutionReason(event.target.value)} minLength={10} maxLength={500} required />
                          </label>
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <button className="btn btn-danger" type="submit" style={{ width: 'auto' }}>Resolve alert</button>
                            <button className="btn btn-secondary" type="button" onClick={() => setResolvingId('')} style={{ width: 'auto' }}>Cancel</button>
                          </div>
                        </form>
                      ) : (
                        <button className="btn btn-secondary" type="button" onClick={() => { setResolvingId(alert._id); setResolutionReason('') }} style={{ width: 'auto', marginTop: 10 }}>
                          Resolve alert
                        </button>
                      )
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
