import { useEffect, useState } from 'react'
import { MapPin, Siren } from 'lucide-react'
import { Link } from 'react-router-dom'
import { locationService } from '../../services/locationService'
import { reportService } from '../../services/reportService'
import { db } from '../../offline/db'
import { useAuth } from '../../context/AuthContext'
import { nepalProvinces } from '../../data/nepalProvinces'
import { useSOS } from '../../context/SOSContext'

const types = ['flooding','rising_water','heavy_rainfall','road_blocked','infrastructure_damage','other']
const districts = nepalProvinces.flatMap((province) => (
  province.districts.map((district) => ({ district, province: province.name }))
))

export default function ReportPage() {
  const [locations, setLocations] = useState([])
  const [locationsLoading, setLocationsLoading] = useState(true)
  const [locationsError, setLocationsError] = useState('')
  const [locationQuery, setLocationQuery] = useState('')
  const [coordinates, setCoordinates] = useState(null)
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState('')
  const [form, setForm] = useState({ locationSelection: '', placeName: '', description: '', reportType: 'flooding' })
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const { user } = useAuth()
  const {
    activeSos,
    loadingSos,
    sosError,
    sosLocationError,
    startSos,
    resolveSos,
  } = useSOS()
  const locationChoices = [
    ...districts.map((item) => ({
      value: `district:${item.district}`,
      label: `${item.district} — ${item.province}`,
    })),
    ...locations.map((location) => ({
      value: `site:${location._id}`,
      label: `${location.locationName} — ${location.district}, ${location.province}`,
    })),
  ]

  const loadLocations = async () => {
    setLocationsLoading(true)
    setLocationsError('')
    try {
      const { data } = await locationService.list({ limit: 100 })
      const nextLocations = data.data || []
      setLocations(nextLocations)
    } catch (err) {
      setLocationsError(err.response?.data?.message || 'Unable to load locations.')
    } finally {
      setLocationsLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    locationService.list({ limit: 100 })
      .then(({ data }) => {
        if (!active) return
        const nextLocations = data.data || []
        setLocations(nextLocations)
      })
      .catch((err) => {
        if (active) setLocationsError(err.response?.data?.message || 'Unable to load locations.')
      })
      .finally(() => {
        if (active) setLocationsLoading(false)
      })
    return () => { active = false }
  }, [])

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setMessage('')
    if (!form.locationSelection || form.description.trim().length < 10) return setError('Choose a location and provide at least 10 characters of description.')
    const selectedSite = form.locationSelection.startsWith('site:')
      ? locations.find((location) => `site:${location._id}` === form.locationSelection)
      : null
    const selectedDistrict = districts.find(
      (location) => `district:${location.district}` === form.locationSelection
    )
    if (!selectedSite && !selectedDistrict && !(form.locationSelection === 'coordinates' && coordinates)) {
      return setError('Choose a district, monitoring site, or use your current location.')
    }
    const location = selectedSite
      ? { locationId: selectedSite._id }
      : selectedDistrict
        ? {
        district: selectedDistrict.district,
        province: selectedDistrict.province,
        ...(form.placeName.trim() ? { placeName: form.placeName.trim() } : {}),
        }
        : {
          latitude: coordinates.latitude,
          longitude: coordinates.longitude,
          ...(form.placeName.trim() ? { placeName: form.placeName.trim() } : {}),
        }
    const report = { clientReportId: crypto.randomUUID(), location, description: form.description.trim(), reportType: form.reportType }
    setSubmitting(true)
    if (!navigator.onLine) {
      await db.reportQueue.put({ ...report, status: 'pending', createdAt: new Date().toISOString() })
      setMessage('Report queued offline. It will be synchronized when connectivity returns.')
      setSubmitting(false)
      return
    }
    try {
      const { data } = await reportService.create(report)
      setMessage(data.message)
      setLocationQuery('')
      setCoordinates(null)
      setForm({ locationSelection: '', placeName: '', description: '', reportType: 'flooding' })
    } catch (err) {
      await db.reportQueue.put({ ...report, status: 'pending', createdAt: new Date().toISOString() })
      setError(`${err.response?.data?.message || 'Submission failed.'} The report was saved for synchronization.`)
    } finally { setSubmitting(false) }
  }

  const chooseLocation = (value) => {
    setLocationQuery(value)
    const choice = locationChoices.find((item) => item.label === value)
    setForm((previous) => ({ ...previous, locationSelection: choice?.value || '' }))
    if (choice) setCoordinates(null)
  }

  const useCurrentLocation = () => {
    setLocationError('')
    if (!navigator.geolocation) {
      setLocationError('Location sharing is not supported here. Search for your district instead.')
      return
    }

    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords: current }) => {
        const next = { latitude: current.latitude, longitude: current.longitude }
        setCoordinates(next)
        setForm((previous) => ({ ...previous, locationSelection: 'coordinates' }))
        setLocationQuery(`Current location (${current.latitude.toFixed(4)}, ${current.longitude.toFixed(4)})`)
        setLocating(false)
      },
      (geoError) => {
        setLocationError(
          geoError.code === 1
            ? 'Location permission was denied. Search for your district or enter a nearby landmark.'
            : 'Could not get your location. Search for your district or enter a nearby landmark.'
        )
        setLocating(false)
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    )
  }

  return (
    <div>
      <div className="label">Community report</div><h1 className="page-title" style={{ margin: '7px 0 18px' }}>Report flooding</h1>
      <section className="surface" aria-labelledby="sos-heading" style={{ maxWidth: 720, padding: 22, marginBottom: 16, borderColor: activeSos ? '#ef4444' : undefined }}>
        <h2 id="sos-heading" style={{ margin: '0 0 8px', fontSize: '1.2rem' }}>Emergency SOS</h2>
        <p className="muted" style={{ margin: '0 0 14px' }}>
          In immediate danger, send your current location to administrators. Keep location sharing enabled while the SOS is active. Contact local emergency services too.
        </p>
        {loadingSos && <div className="muted" role="status">Checking SOS status…</div>}
        {!loadingSos && !activeSos && <button type="button" className="btn btn-danger" onClick={startSos}>
          <Siren size={18} /> Send SOS with my location
        </button>}
        {activeSos && <div role="status" style={{ display: 'grid', gap: 10 }}>
          <strong style={{ color: '#f87171' }}>SOS sent — administrators have been notified.</strong>
          <span className="muted">Your latest location is shared while this alert is active.</span>
          <button type="button" className="btn btn-secondary" onClick={resolveSos}>I’m safe — close SOS</button>
        </div>}
        {sosError && <p className="form-error" role="alert" style={{ marginBottom: 0 }}>{sosError}</p>}
        {sosLocationError && activeSos && <p className="form-error" role="alert" style={{ marginBottom: 0 }}>{sosLocationError}</p>}
      </section>
      <div className="surface" style={{ maxWidth: 720, padding: 22 }}>
        <p className="muted" style={{ marginTop: 0 }}>Community reports are not official automatic flood alerts. They are reviewed by administrators before verification.</p>
        {message && <div className="form-success" role="status" style={{ marginBottom: 14 }}>{message}</div>}
        {error && <div className="form-error" style={{ marginBottom: 14 }}>{error}</div>}
        <form onSubmit={submit} style={{ display: 'grid', gap: 14 }}>
          <div>
            <label htmlFor="report-location"><span className="label">Search district or monitoring site</span></label>
            <div className="report-location-controls">
              <input
                id="report-location"
                className="field"
                list="report-location-options"
                value={locationQuery}
                onChange={(event) => chooseLocation(event.target.value)}
                placeholder="Type a district, province, or river site"
                autoComplete="off"
                required
              />
              <datalist id="report-location-options">
                {locationChoices.map((choice) => <option value={choice.label} key={choice.value} />)}
              </datalist>
              <button type="button" className="btn btn-secondary report-location-button" onClick={useCurrentLocation} disabled={locating}>
                <MapPin size={17} /> {locating ? 'Locating…' : 'Use my location'}
              </button>
            </div>
            {form.locationSelection === 'coordinates' && coordinates && <p className="muted" role="status">Your coordinates will be included with this report. You can still add a nearby landmark below.</p>}
            {locationError && <p className="form-error" role="alert">{locationError}</p>}
          </div>
          {form.locationSelection !== '' && form.locationSelection.startsWith('site:') ? null : <label><span className="label">Specific place or nearby landmark (optional)</span><input className="field" value={form.placeName} onChange={(e) => setForm({ ...form, placeName: e.target.value })} maxLength={160} placeholder="Village, neighborhood, or nearby landmark" /></label>}
          {locationsLoading && <div className="muted" role="status">Loading saved sites; you can still search districts.</div>}
          {locationsError && <div className="muted" role="status">Saved monitoring locations could not be loaded. You can still choose a district. <button type="button" className="btn btn-secondary" onClick={loadLocations}>Retry</button></div>}
          {user?.userRole === 'admin' && <div className="muted">To add a monitored river site, use <Link to="/admin/locations" style={{ color: '#35baf2' }}>Admin locations</Link>.</div>}
          <label><span className="label">Report category</span><select className="field" value={form.reportType} onChange={(e) => setForm({ ...form, reportType: e.target.value })}>{types.map((type) => <option value={type} key={type}>{type.replaceAll('_',' ')}</option>)}</select></label>
          <label><span className="label">Description</span><textarea className="field" rows={5} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} minLength={10} maxLength={2000} required placeholder="Describe what you observed..." /><span className="muted" style={{ fontSize: '.82rem' }}>At least 10 characters. Add a landmark if you can.</span></label>
          <button className="btn btn-primary" disabled={submitting}>{submitting ? 'Submitting…' : 'Submit report'}</button>
        </form>
      </div>
    </div>
  )
}
