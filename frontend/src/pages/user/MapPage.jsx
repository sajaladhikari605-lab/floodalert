import { useEffect, useMemo, useState } from 'react'
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet'
import { alertService } from '../../services/alertService'
import { locationService } from '../../services/locationService'
import MonitoringStatus from '../../components/common/MonitoringStatus'
import { formatAlertLocationName } from '../../utils/alertPresentation'
import { useLanguage } from '../../context/useLanguage'

function FocusLocations({ locations }) {
  const map = useMap()

  useEffect(() => {
    if (locations.length === 1) {
      map.setView([locations[0].latitude, locations[0].longitude], Math.max(map.getZoom(), 9), { animate: false })
    } else if (locations.length > 1) {
      map.fitBounds(locations.map((location) => [location.latitude, location.longitude]), {
        padding: [32, 32],
        maxZoom: 9,
      })
    }
  }, [locations, map])

  return null
}

export default function MapPage() {
  const [summary, setSummary] = useState(null)
  const [alerts, setAlerts] = useState([])
  const [loading, setLoading] = useState(true)
  const [monitoringError, setMonitoringError] = useState('')
  const [alertsError, setAlertsError] = useState('')
  const { language } = useLanguage()
  const isNepali = language === 'ne'

  useEffect(() => {
    Promise.allSettled([
      locationService.monitoringSummary(),
      alertService.active({ limit: 100 }),
    ]).then(([monitoringResult, alertsResult]) => {
      if (monitoringResult.status === 'fulfilled') setSummary(monitoringResult.value.data)
      else setMonitoringError(isNepali ? 'अनुगमनको अवस्था जाँच्न सकिएन। हालको जोखिम पुष्टि गर्न सकिँदैन।' : 'Monitoring status could not be checked. Current flood risk cannot be verified.')
      if (alertsResult.status === 'fulfilled') setAlerts(alertsResult.value.data.data || [])
      else setAlertsError(isNepali ? 'चेतावनी सूची उपलब्ध छैन।' : 'The active-alert list is unavailable.')
    }).finally(() => setLoading(false))
  }, [isNepali])

  const locations = useMemo(
    () => (summary?.locations || []).filter(
      (location) => Number.isFinite(location.latitude) && Number.isFinite(location.longitude)
    ),
    [summary?.locations]
  )
  const isSimulation = summary?.mode === 'simulation' || summary?.status === 'simulation'
  const headingLabel = isSimulation
    ? (isNepali ? 'नारायणी नमूना स्थल · चितवन' : 'Narayani sample site · Chitwan')
    : summary?.isLive
      ? (isNepali ? 'अनुगमन गरिएका स्थल' : 'Monitored sites')
      : (isNepali ? 'अनुगमन अवस्था उपलब्ध छैन' : 'Monitoring status unavailable')

  return (
    <div>
      <div className="label">{headingLabel}</div>
      <h1 className="page-title" style={{ margin: '7px 0 18px' }}>{isNepali ? 'बाढी अनुगमन नक्सा' : 'Flood monitoring map'}</h1>
      <MonitoringStatus status={summary} loading={loading} error={monitoringError} />
      {alertsError && <p className="form-error" role="status">{alertsError}</p>}
      <div className="surface" style={{ overflow: 'hidden', height: 'min(520px, 60dvh)', minHeight: 300 }}>
        <MapContainer center={[28.3949, 84.1240]} zoom={7} style={{ height: '100%', width: '100%' }} aria-label={isNepali ? 'अनुगमन स्थलहरूको नक्सा' : 'Map of monitored sites'}>
          <FocusLocations locations={locations} />
          <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          {locations.map((location) => {
            const alertCount = alerts.filter((alert) => alert.location?._id === location._id).length
            const isSynthetic = location.latestReading?.source === 'simulation'
              || location.latestReading?.dataQuality?.quality === 'simulated'
            const color = isSimulation ? '#e4b341' : alertCount ? '#ef5a5a' : '#35baf2'
            const displayName = formatAlertLocationName(location)
            return <CircleMarker key={location._id} center={[location.latitude, location.longitude]} radius={alertCount ? 10 : 7} pathOptions={{ color, fillColor: color, fillOpacity: 0.75 }}>
              <Popup>
                <strong>{displayName}</strong><br />
                {location.district || (isNepali ? 'जिल्ला उपलब्ध छैन' : 'District unavailable')}<br />
                {isSynthetic
                  ? (isNepali ? 'कृत्रिम प्रदर्शन मापन' : 'Synthetic demonstration reading')
                  : location.isFresh
                    ? `${isNepali ? 'मापन' : 'Reading'}: ${new Date(location.latestReading.recordedAt).toLocaleString()}`
                    : (isNepali ? 'ताजा मापन उपलब्ध छैन' : 'No current reading')}<br />
                {alertsError
                  ? (isNepali ? 'चेतावनी संख्या उपलब्ध छैन' : 'Alert count unavailable')
                  : `${alertCount} ${isNepali ? 'सक्रिय चेतावनी' : 'active system alert(s)'}`}
              </Popup>
            </CircleMarker>
          })}
        </MapContainer>
      </div>
      {!loading && locations.length === 0 && <p className="muted" role="status">{isNepali ? 'देखाउन अनुगमन स्थल छैन। यो नक्साले समुदायका रिपोर्ट स्थान देखाउँदैन।' : 'No monitored sites are available to display. This map does not show community report locations.'}</p>}
    </div>
  )
}
