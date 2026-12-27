import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { adminService } from '../../services/adminService'

const readingQualityLabels = {
  high: 'Good',
  medium: 'Fair',
  low: 'Needs checking',
  simulated: 'Demo (not real)',
}

const formatNumber = (value) => (
  Number.isFinite(value) ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value) : null
)

const formatDuration = (minutes) => {
  if (!Number.isInteger(minutes) || minutes < 1) return null
  if (minutes % 1440 === 0) {
    const days = minutes / 1440
    return `${days} ${days === 1 ? 'day' : 'days'}`
  }
  if (minutes % 60 === 0) {
    const hours = minutes / 60
    return `${hours} ${hours === 1 ? 'hour' : 'hours'}`
  }
  return `${minutes} minutes`
}

const formatRecordedAt = (value) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Time unavailable' : date.toLocaleString()
}

export default function AdminManagementPage() {
  const { section } = useParams()
  const [result, setResult] = useState({ section: null, items: [], error: '' })

  useEffect(() => {
    const loaders = {
      users: () => adminService.users({ limit: 100 }),
      readings: () => adminService.readings({ limit: 100 }),
      alerts: () => adminService.alerts({ limit: 100 }),
      activity: () => adminService.activity({ limit: 100 }),
    }
    const load = loaders[section]
    if (!load) return undefined

    let active = true
    load()
      .then(({ data }) => {
        if (active) {
          setResult({
            section,
            items: data.data || data.users || data.readings || data.alerts || data.activity || [],
            error: '',
          })
        }
      })
      .catch((err) => {
        if (active) {
          setResult({
            section,
            items: [],
            error: err.response?.data?.message || `Unable to load ${section}`,
          })
        }
      })
    return () => { active = false }
  }, [section])

  const title = section ? section[0].toUpperCase() + section.slice(1) : 'Management'
  const sectionResult = result.section === section ? result : { items: [], error: '' }
  const isLoading = ['users', 'readings', 'alerts', 'activity'].includes(section) && result.section !== section

  return (
    <div>
      <div className="label">Administration</div><h1 className="page-title" style={{ margin:'7px 0 18px' }}>{title}</h1>
      {section === 'readings' && <p className="muted">Recent water and rain measurements from monitored sites. Demo readings are not real.</p>}
      {sectionResult.error && <div className="form-error" role="alert">{sectionResult.error}</div>}
      {sectionResult.error ? null : isLoading ? <div className="skeleton" style={{ height: 180 }} role="status" aria-label={`Loading ${section}`} /> : sectionResult.items.length === 0 ? (
        <div className="empty-state">{section === 'readings' ? 'No readings yet.' : `No ${section} data returned.`}</div>
      ) : section === 'readings' ? <div className="surface" style={{ overflowX:'auto' }}>
        <table style={{ width:'100%',borderCollapse:'collapse' }}>
          <thead><tr style={{ borderBottom:'1px solid var(--border)', textAlign:'left' }}>
            {['Site', 'Water level', 'Rainfall', 'Recorded', 'Source'].map((heading) => <th key={heading} style={{ padding:12 }}>{heading}</th>)}
          </tr></thead>
          <tbody>{sectionResult.items.map((reading, index) => {
            const location = reading.locationId && typeof reading.locationId === 'object'
              ? reading.locationId
              : null
            const quality = reading.dataQuality?.quality
            const isDemo = reading.source === 'simulation' || quality === 'simulated'
            const waterLevel = formatNumber(reading.riverWaterLevel)
            const rainfall = formatNumber(reading.rainfall)
            const rainfallDuration = formatDuration(reading.rainfallPeriodMinutes)
            const source = isDemo ? 'Demo (not real)' : reading.source || 'Unknown'

            return (
              <tr key={reading._id || index} style={{ borderBottom:'1px solid var(--border)' }}>
                <td style={{ padding:12,verticalAlign:'top' }}>
                  <strong>{location?.locationName || location?.riverName || 'Unknown site'}</strong>
                  <div className="muted">{[location?.district, location?.province].filter(Boolean).join(' · ')}</div>
                </td>
                <td style={{ padding:12,verticalAlign:'top' }}>
                  {waterLevel ? `${waterLevel} ${reading.riverWaterLevelUnit || ''}`.trim() : 'No reading'}
                </td>
                <td style={{ padding:12,verticalAlign:'top' }}>
                  {rainfall ? `${rainfall} ${reading.rainfallUnit || ''}${rainfallDuration ? ` over ${rainfallDuration}` : ''}`.trim() : 'No reading'}
                </td>
                <td style={{ padding:12,verticalAlign:'top' }}>{formatRecordedAt(reading.recordedAt)}</td>
                <td style={{ padding:12,verticalAlign:'top' }}>
                  <div>{source}</div>
                  {!isDemo && quality && <div className="muted">Data quality: {readingQualityLabels[quality] || 'Unknown'}</div>}
                </td>
              </tr>
            )
          })}</tbody>
        </table>
      </div> : <div className="surface" style={{ overflowX:'auto' }}>
        <table style={{ width:'100%',borderCollapse:'collapse' }}>
          <tbody>{sectionResult.items.map((item,index) => <tr key={item._id || index} style={{ borderBottom:'1px solid var(--border)' }}>
            {Object.entries(item).slice(0,6).map(([key,value]) => <td key={key} style={{ padding:12,verticalAlign:'top',fontSize:'13px' }}><div className="label">{key}</div><div style={{marginTop:4}}>{typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value ?? '-')}</div></td>)}
          </tr>)}</tbody>
        </table>
      </div>}
    </div>
  )
}
