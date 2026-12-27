import { useEffect, useState } from 'react'
import { locationService } from '../../services/locationService'
import MonitoringStatus from '../../components/common/MonitoringStatus'
import { useLanguage } from '../../context/useLanguage'
import { formatAlertLocationName } from '../../utils/alertPresentation'

const formatMeasurement = (value, unit, periodMinutes) => {
  if (!Number.isFinite(value)) return null
  const period = periodMinutes ? ` / ${periodMinutes} min` : ''
  return `${value} ${unit || ''}${period}`.trim()
}

export default function MonitoringPage() {
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const { language } = useLanguage()

  useEffect(() => {
    locationService.monitoringSummary()
      .then(({ data }) => setSummary(data))
      .catch(() => setError('Monitoring data could not be loaded. No current flood status can be verified.'))
      .finally(() => setLoading(false))
  }, [])

  const locations = summary?.locations || []
  const hasDemoData = summary?.mode === 'simulation'
  const isNepali = language === 'ne'
  const pageLabel = hasDemoData
    ? (isNepali ? 'नारायणी नमूना मापन · कृत्रिम तथ्याङ्क' : 'NARAYANI SAMPLE · SYNTHETIC DATA')
    : summary?.isLive
      ? (isNepali ? 'बाह्य स्रोतका मापन' : 'External provider readings')
      : (isNepali ? 'अनुगमनको अवस्था' : 'Monitoring status')

  return (
    <div>
      <div className="label">{pageLabel}</div>
      <h1 className="page-title" style={{ margin: '7px 0 18px' }}>{isNepali ? 'बाढी अनुगमन' : 'Flood monitoring'}</h1>
      <MonitoringStatus status={summary} loading={loading} error={error} />
      {loading ? <div className="skeleton" style={{ height: 220 }} /> : locations.length === 0 ? (
        <div className="empty-state">
          {isNepali ? 'अनुगमन गरिने नदीस्थल सेटअप गरिएको छैन। समुदाय रिपोर्ट र जिल्ला छनोट उपलब्ध छन्, तर प्रत्यक्ष नदी जोखिम पुष्टि गर्न सकिँदैन।' : 'No monitored river sites are configured. Community reports and district choices remain available, but live river risk cannot be verified.'}
        </div>
      ) : (
        <>
          <p className="muted">
            {hasDemoData
              ? (isNepali ? 'यी कृत्रिम नमूना मान हुन्, नदीको आजको अवस्था होइनन्। स्थानीय निकायको सूचना हेर्नुहोस्।' : 'Synthetic sample values only; they do not describe today’s river conditions. Check local authority updates.')
              : (isNepali ? 'उपलब्ध स्रोतका पछिल्ला मापन मात्र। चेतावनीका लागि आधिकारिक सूचना हेर्नुहोस्; मापन मात्र उद्धार आदेश होइन।' : 'Latest provider measurements only. Use the official alerts page for issued warnings; readings alone are not an evacuation instruction.')}
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 12 }}>
            {locations.map((location) => {
              const reading = location.latestReading
              const isSynthetic = reading?.source === 'simulation' || reading?.dataQuality?.quality === 'simulated'
              const displayName = formatAlertLocationName(location)
              return (
                <article className="surface" key={location._id} style={{ padding: 16, minWidth: 0 }}>
                  {isSynthetic && <div className="badge badge-moderate" role="note">{isNepali ? 'नमूना मापन · कृत्रिम' : 'Sample reading'}</div>}
                  <div className="label">{location.district}, {location.province}</div>
                  <h2 style={{ fontSize: '1.05rem', margin: '8px 0 5px' }}>{displayName}</h2>
                  {!isSynthetic && <p className="muted" style={{ fontSize: '.86rem', marginTop: 0 }}>{location.riverName}</p>}
                  {!reading ? <p role="status">{isNepali ? 'यस स्थलको मापन रेकर्ड गरिएको छैन।' : 'No reading has been recorded for this site.'}</p> : (
                    <div style={{ display: 'grid', gap: 7 }}>
                      {Number.isFinite(reading.riverWaterLevel) && (
                        <div><span className="muted">{isNepali ? 'नदीको सतह: ' : 'River level: '}</span><strong>{formatMeasurement(reading.riverWaterLevel, reading.riverWaterLevelUnit)}</strong></div>
                      )}
                      {Number.isFinite(reading.rainfall) && (
                        <div><span className="muted">{isNepali ? 'वर्षा: ' : 'Rainfall: '}</span><strong>{formatMeasurement(reading.rainfall, reading.rainfallUnit, reading.rainfallPeriodMinutes)}</strong></div>
                      )}
                      {!isSynthetic && (
                        <>
                          <div className="muted" style={{ fontSize: '.82rem' }}>
                            {location.isFresh ? (isNepali ? 'रेकर्ड गरिएको' : 'Recorded') : (isNepali ? 'अन्तिम रेकर्ड' : 'Last recorded')} {new Date(reading.recordedAt).toLocaleString()}
                          </div>
                          <div className="muted" style={{ fontSize: '.82rem' }}>
                            {isNepali ? 'स्रोत' : 'Source'}: {reading.source} · {isNepali ? 'गुणस्तर' : 'Quality'}: {reading.dataQuality?.quality || (isNepali ? 'अज्ञात' : 'unknown')}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
