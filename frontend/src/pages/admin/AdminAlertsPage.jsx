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

const severityOptions = [
  ['low', 'Low — small danger'],
  ['moderate', 'Moderate — some danger'],
  ['high', 'High — serious danger'],
  ['critical', 'Critical — extreme danger'],
]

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
      setSuccess('Warning is now public. Subscribers to this location may receive a notification.')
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
      setSuccess('Warning closed. It no longer appears as active.')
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
      <p className="muted">Choose where the danger is, how serious it is, and what people should do. Publish only confirmed information. Warnings are public and may notify subscribers.</p>
      {error && <div className="form-error" role="alert">{error}</div>}
      {success && <div className="form-success" role="status">{success}</div>}

      <div className="admin-alert-grid">
        <section className="surface" style={{ padding: 18 }}>
          <h2 style={{ marginTop: 0 }}>Send a flood warning</h2>
          <p className="muted">Check the information first. This is not an official warning service. The warning will appear publicly, and people subscribed to that location may receive a notification.</p>
          <form onSubmit={publishAlert} style={{ display: 'grid', gap: 12 }}>
            <label>
              <span className="label">Affected location</span>
              <select className="field" name="locationId" value={form.locationId} onChange={updateField} required>
                <option value="">Choose a location</option>
                {locations.map((location) => (
                  <option key={location._id} value={location._id}>
                    {[formatAlertLocationName(location), location.district, location.province].filter(Boolean).join(' · ')}
                  </option>
                ))}
              </select>
              {locations.length === 0 && !loading && <span className="muted">No locations available. Add a location before sending a warning.</span>}
            </label>
            <label>
              <span className="label">How serious is the danger?</span>
              <select className="field" name="severity" value={form.severity} onChange={updateField} required>
                {severityOptions.map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              <span className="muted">Choose a level based on confirmed local information.</span>
            </label>
            <label>
              <span className="label">Short warning title</span>
              <input className="field" name="title" value={form.title} onChange={updateField} minLength={2} maxLength={160} required placeholder="Example: Flooding near the bridge" />
            </label>
            <label>
              <span className="label">What is happening?</span>
              <textarea className="field" name="description" value={form.description} onChange={updateField} minLength={10} maxLength={2000} rows={4} required placeholder="Describe the danger and who may be affected." />
            </label>
            <label>
              <span className="label">What should people do? (optional)</span>
              <textarea className="field" name="safetyInstructions" value={form.safetyInstructions} onChange={updateField} maxLength={5000} rows={3} placeholder="Write one action per line. General safety advice is used if left blank." />
            </label>
            <label>
              <span className="label">Keep this warning active for</span>
              <select className="field" name="expiresInHours" value={form.expiresInHours} onChange={updateField} required>
                {[1, 3, 6, 12, 24, 48, 72].map((hours) => (
                  <option key={hours} value={hours}>{hours} {hours === 1 ? 'hour' : 'hours'}</option>
                ))}
              </select>
            </label>
            <button className="btn btn-primary" type="submit" disabled={submitting || loading || locations.length === 0} style={{ width: 'fit-content' }}>
              {submitting ? 'Sending…' : 'Send warning'}
            </button>
          </form>
        </section>

        <section>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
            <h2 style={{ margin: 0 }}>Warnings already sent</h2>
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
                            <span className="label">Why are you closing this warning?</span>
                            <input className="field" value={resolutionReason} onChange={(event) => setResolutionReason(event.target.value)} minLength={10} maxLength={500} required />
                          </label>
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <button className="btn btn-danger" type="submit" style={{ width: 'auto' }}>Close warning</button>
                            <button className="btn btn-secondary" type="button" onClick={() => setResolvingId('')} style={{ width: 'auto' }}>Cancel</button>
                          </div>
                        </form>
                      ) : (
                        <button className="btn btn-secondary" type="button" onClick={() => { setResolvingId(alert._id); setResolutionReason('') }} style={{ width: 'auto', marginTop: 10 }}>
                          Close warning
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
