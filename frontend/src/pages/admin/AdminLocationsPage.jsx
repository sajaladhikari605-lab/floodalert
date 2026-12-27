import { useEffect, useState } from 'react'
import { adminService } from '../../services/adminService'

export default function AdminLocationsPage() {
  const [locations, setLocations] = useState([])
  const [form, setForm] = useState({ locationName: '', district: '', province: '', latitude: '', longitude: '', riverName: '', warningThreshold: '', dangerThreshold: '', waterLevelUnit: 'm', monitored: false })
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = () => adminService.locations({ limit: 100 }).then(({ data }) => setLocations(data.data || data.locations || [])).catch((err) => setError(err.response?.data?.message || 'Unable to load locations'))
  useEffect(() => { load() }, [])

  const submit = async (event) => {
    event.preventDefault(); setError(''); setMessage('')
    try {
      await adminService.createLocation({
        locationName: form.locationName,
        district: form.district,
        province: form.province,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        riverName: form.riverName,
        ...(form.monitored ? {
          warningThreshold: Number(form.warningThreshold),
          dangerThreshold: Number(form.dangerThreshold),
          waterLevelUnit: form.waterLevelUnit,
        } : {}),
        monitored: form.monitored,
      })
      setMessage('Location created')
      setForm({ locationName: '', district: '', province: '', latitude: '', longitude: '', riverName: '', warningThreshold: '', dangerThreshold: '', waterLevelUnit: 'm', monitored: false })
      load()
    } catch (err) { setError(err.response?.data?.message || 'Unable to create location') }
  }

  const update = (event) => setForm({ ...form, [event.target.name]: event.target.type === 'checkbox' ? event.target.checked : event.target.value })
  const locationFields = [
    ['locationName', 'Location name'],
    ['district', 'District'],
    ['province', 'Province'],
    ['latitude', 'Latitude'],
    ['longitude', 'Longitude'],
    ['riverName', 'River name'],
  ]
  const thresholdFields = [
    ['warningThreshold', 'Warning water level'],
    ['dangerThreshold', 'Danger water level'],
  ]

  return (
    <div>
      <div className="label">Location management</div><h1 className="page-title" style={{ margin: '7px 0 18px' }}>Monitored locations</h1>
      {error && <div className="form-error">{error}</div>} {message && <div className="form-error" style={{ color:'#b9eccb',borderColor:'rgba(72,196,122,.28)',background:'rgba(72,196,122,.10)',marginBottom:12 }}>{message}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px,.7fr) minmax(0,1.3fr)', gap: 14 }}>
        <form className="surface" onSubmit={submit} style={{ padding: 18, display: 'grid', gap: 10 }}>
          <h2 style={{ margin: 0 }}>Create location</h2>
          {locationFields.map(([name, label]) => <label key={name}><span className="label">{label}</span><input className="field" name={name} value={form[name]} onChange={update} type={['latitude', 'longitude'].includes(name) ? 'number' : 'text'} step="any" required /></label>)}
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" name="monitored" checked={form.monitored} onChange={update} /> Monitored</label>
          {form.monitored && <>
            {thresholdFields.map(([name, label]) => <label key={name}><span className="label">{label}</span><input className="field" name={name} value={form[name]} onChange={update} type="number" step="any" required /></label>)}
            <label><span className="label">Water level unit</span><select className="field" name="waterLevelUnit" value={form.waterLevelUnit} onChange={update}><option value="m">Meters (m)</option><option value="cm">Centimeters (cm)</option><option value="ft">Feet (ft)</option></select></label>
            <p className="muted" style={{ margin: 0, fontSize: '.82rem' }}>Enter warning and danger levels verified for this location and river.</p>
          </>}
          <button className="btn btn-primary">Create location</button>
        </form>
        <section className="surface" style={{ padding: 18 }}><h2 style={{ marginTop: 0 }}>Locations</h2>{locations.length === 0 ? <div className="empty-state">No locations returned.</div> : locations.map((location) => <div key={location._id} style={{ display:'grid',gridTemplateColumns:'1fr auto',gap:8,borderTop:'1px solid var(--border)',padding:'10px 0' }}><div><strong>{location.locationName}</strong><div className="muted" style={{fontSize:'12px'}}>{location.district} · {location.province}</div></div><span className="badge badge-low">{location.monitored ? 'monitored' : 'paused'}</span></div>)}</section>
      </div>
    </div>
  )
}
