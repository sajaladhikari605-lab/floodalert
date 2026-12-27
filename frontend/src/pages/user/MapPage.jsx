import { useEffect, useMemo, useState } from 'react'
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, useMap } from 'react-leaflet'
import { Hospital, MapPin, Radio, ShieldAlert } from 'lucide-react'
import { alertService } from '../../services/alertService'
import { locationService } from '../../services/locationService'
import MonitoringStatus from '../../components/common/MonitoringStatus'
import { formatAlertLocationName } from '../../utils/alertPresentation'
import { useLanguage } from '../../context/useLanguage'

const BHARATPUR = {
  south: 27.52,
  west: 84.25,
  north: 27.82,
  east: 84.65,
}
const BHARATPUR_CENTER = [27.683, 84.433]
const BHARATPUR_BOUNDS = [
  [BHARATPUR.south, BHARATPUR.west],
  [BHARATPUR.north, BHARATPUR.east],
]
const OVERPASS_URL = 'https://overpass-api.de/api/interpreter'
const ROUTING_URL = 'https://router.project-osrm.org/route/v1/driving'
const MAP_COLORS = {
  monitored: '#34785d',
  alert: '#b84232',
  sample: '#bf862d',
  hospital: '#8052a2',
  user: '#3272b5',
}

const text = {
  en: {
    heading: 'Bharatpur, Chitwan',
    mapTitle: 'Bharatpur map',
    hospitalsTitle: 'Nearby hospitals',
    hospitalsHelp: 'Allow location access to see the closest hospitals. The straight-line distance is approximate; choose a driving route for road distance and time. Your location goes to the routing service only when you request a route.',
    findHospitals: 'Find hospitals near me',
    locating: 'Finding your location…',
    loadingHospitals: 'Loading Bharatpur hospitals…',
    noHospitals: 'No hospitals were found in the OpenStreetMap data for this area.',
    retry: 'Try again',
    outOfArea: 'Your location is outside the Bharatpur map area.',
    locationDenied: 'Location permission is needed to find nearby hospitals.',
    locationUnavailable: 'Could not get your location. Please try again.',
    locationUnsupported: 'This browser does not support location sharing.',
    locationError: 'Hospital data could not be loaded. Check your connection and try again.',
    hospitalTimeout: 'Hospital data took too long to load. Please try again.',
    routeError: 'Could not get a driving route. Please try again.',
    routeTimeout: 'The routing service took too long to respond. Please try again.',
    showRoute: 'Show driving route',
    routing: 'Finding route…',
    routeSummary: (distance, minutes) => `${distance} km · about ${minutes} min`,
    routeDisclosure: 'A route request sends your location and the hospital location to the public routing service.',
    osmCredit: 'Hospital map data © OpenStreetMap contributors. Driving routes via OSRM.',
    hospital: 'Hospital',
    noRoute: 'Choose a hospital to see its route on the map.',
    monitoringUnavailable: 'Monitoring status unavailable',
    mapLabel: 'Map of Bharatpur hospitals and monitored sites',
    mapIntro: 'View monitored sites, public alerts, and nearby hospitals around Bharatpur.',
    monitoredLegend: 'Monitored site',
    alertLegend: 'Active alert',
    sampleLegend: 'Sample reading',
    hospitalLegend: 'Hospital',
    userLegend: 'Your location',
    mapKey: 'Map key',
    siteCount: (count) => `${count} monitored ${count === 1 ? 'site' : 'sites'}`,
    hospitalCount: (count) => `${count} ${count === 1 ? 'hospital' : 'hospitals'} found`,
  },
  ne: {
    heading: 'भरतपुर, चितवन',
    mapTitle: 'भरतपुरको नक्सा',
    hospitalsTitle: 'नजिकका अस्पताल',
    hospitalsHelp: 'नजिकका अस्पताल हेर्न स्थान अनुमति दिनुहोस्। सिधा दूरी अनुमानित हो; सवारी मार्ग छानेपछि सडकको दूरी र समय देखिन्छ। मार्ग अनुरोध गरेपछि मात्र तपाईंको स्थान मार्ग सेवामा पठाइन्छ।',
    findHospitals: 'मेरो नजिकका अस्पताल खोज्नुहोस्',
    locating: 'तपाईंको स्थान खोज्दै…',
    loadingHospitals: 'भरतपुरका अस्पताल लोड हुँदैछन्…',
    noHospitals: 'यस क्षेत्रमा OpenStreetMap मा अस्पताल भेटिएन।',
    retry: 'फेरि प्रयास गर्नुहोस्',
    outOfArea: 'तपाईंको स्थान भरतपुर नक्सा क्षेत्रभन्दा बाहिर छ।',
    locationDenied: 'नजिकका अस्पताल खोज्न स्थान अनुमति चाहिन्छ।',
    locationUnavailable: 'तपाईंको स्थान पत्ता लागेन। फेरि प्रयास गर्नुहोस्।',
    locationUnsupported: 'यो ब्राउजरले स्थान साझेदारी समर्थन गर्दैन।',
    locationError: 'अस्पतालको तथ्याङ्क लोड भएन। इन्टरनेट जाँचेर फेरि प्रयास गर्नुहोस्।',
    hospitalTimeout: 'अस्पतालको तथ्याङ्क लोड हुन ढिलो भयो। फेरि प्रयास गर्नुहोस्।',
    routeError: 'सवारी मार्ग पत्ता लागेन। फेरि प्रयास गर्नुहोस्।',
    routeTimeout: 'मार्ग सेवाबाट जवाफ आउन ढिलो भयो। फेरि प्रयास गर्नुहोस्।',
    showRoute: 'सवारी मार्ग देखाउनुहोस्',
    routing: 'मार्ग खोज्दै…',
    routeSummary: (distance, minutes) => `${distance} कि.मि. · करिब ${minutes} मिनेट`,
    routeDisclosure: 'मार्ग अनुरोध गर्दा तपाईंको स्थान र अस्पतालको स्थान सार्वजनिक मार्ग सेवामा पठाइन्छ।',
    osmCredit: 'अस्पताल नक्सा तथ्याङ्क © OpenStreetMap contributors। सवारी मार्ग OSRM बाट।',
    hospital: 'अस्पताल',
    noRoute: 'नक्सामा मार्ग हेर्न अस्पताल छान्नुहोस्।',
    monitoringUnavailable: 'अनुगमन अवस्था उपलब्ध छैन',
    mapLabel: 'भरतपुरका अस्पताल र अनुगमन स्थलको नक्सा',
    mapIntro: 'भरतपुर वरपरका अनुगमन स्थल, सार्वजनिक चेतावनी र नजिकका अस्पताल हेर्नुहोस्।',
    monitoredLegend: 'अनुगमन स्थल',
    alertLegend: 'सक्रिय चेतावनी',
    sampleLegend: 'नमूना मापन',
    hospitalLegend: 'अस्पताल',
    userLegend: 'तपाईंको स्थान',
    mapKey: 'नक्सा सङ्केत',
    siteCount: (count) => `${count} अनुगमन स्थल`,
    hospitalCount: (count) => `${count} अस्पताल भेटिए`,
  },
}

function isInBharatpur(latitude, longitude) {
  return latitude >= BHARATPUR.south
    && latitude <= BHARATPUR.north
    && longitude >= BHARATPUR.west
    && longitude <= BHARATPUR.east
}

function distanceInKm(from, to) {
  const toRadians = (degrees) => degrees * Math.PI / 180
  const latitudeDifference = toRadians(to.latitude - from.latitude)
  const longitudeDifference = toRadians(to.longitude - from.longitude)
  const arc = Math.sin(latitudeDifference / 2) ** 2
    + Math.cos(toRadians(from.latitude))
    * Math.cos(toRadians(to.latitude))
    * Math.sin(longitudeDifference / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(arc), Math.sqrt(1 - arc))
}

function getHospitalQuery() {
  const box = `${BHARATPUR.south},${BHARATPUR.west},${BHARATPUR.north},${BHARATPUR.east}`
  return `[out:json][timeout:20];(node["amenity"="hospital"](${box});way["amenity"="hospital"](${box});relation["amenity"="hospital"](${box});node["healthcare"="hospital"](${box});way["healthcare"="hospital"](${box});relation["healthcare"="hospital"](${box}););out center tags;`
}

function FocusLocations({ locations }) {
  const map = useMap()

  useEffect(() => {
    if (locations.length === 1) {
      map.setView([locations[0].latitude, locations[0].longitude], 11, { animate: false })
    } else if (locations.length > 1) {
      map.fitBounds(locations.map((location) => [location.latitude, location.longitude]), {
        padding: [32, 32],
        maxZoom: 11,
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
  const [hospitals, setHospitals] = useState([])
  const [hospitalsLoading, setHospitalsLoading] = useState(true)
  const [hospitalsError, setHospitalsError] = useState('')
  const [hospitalRetry, setHospitalRetry] = useState(0)
  const [userLocation, setUserLocation] = useState(null)
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState('')
  const [route, setRoute] = useState(null)
  const [routeLoadingId, setRouteLoadingId] = useState('')
  const [routeError, setRouteError] = useState('')
  const { language } = useLanguage()
  const isNepali = language === 'ne'
  const copy = text[isNepali ? 'ne' : 'en']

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

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 25000)

    fetch(`${OVERPASS_URL}?data=${encodeURIComponent(getHospitalQuery())}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('Hospital data request failed')
        const data = await response.json()
        if (!Array.isArray(data.elements)) throw new Error('Hospital data response is invalid')
        return data
      })
      .then((data) => {
        const nextHospitals = (data.elements || [])
          .map((element) => {
            const latitude = element.lat ?? element.center?.lat
            const longitude = element.lon ?? element.center?.lon
            const name = element.tags?.['name:en'] || element.tags?.name
            const specialities = element.tags?.['healthcare:speciality'] || ''
            return {
              id: `${element.type}/${element.id}`,
              name,
              latitude,
              longitude,
              isVeterinary: /veterinary|animal/i.test(`${name || ''} ${specialities}`),
            }
          })
          .filter((hospital) => (
            hospital.name
            && !hospital.isVeterinary
            && Number.isFinite(hospital.latitude)
            && Number.isFinite(hospital.longitude)
            && isInBharatpur(hospital.latitude, hospital.longitude)
          ))
        const uniqueHospitals = nextHospitals.filter((hospital, index) => (
          !nextHospitals.slice(0, index).some((previous) => (
            previous.name.trim().toLowerCase() === hospital.name.trim().toLowerCase()
            && distanceInKm(hospital, previous) < 0.1
          ))
        ))
        if (active) setHospitals(uniqueHospitals)
      })
      .catch((error) => {
        if (active) setHospitalsError(error.name === 'AbortError' ? 'timeout' : 'unavailable')
      })
      .finally(() => {
        clearTimeout(timeoutId)
        if (active) setHospitalsLoading(false)
      })

    return () => {
      active = false
      clearTimeout(timeoutId)
      controller.abort()
    }
  }, [hospitalRetry])

  const locations = useMemo(
    () => (summary?.locations || []).filter((location) => (
      Number.isFinite(location.latitude)
      && Number.isFinite(location.longitude)
      && isInBharatpur(location.latitude, location.longitude)
    )),
    [summary?.locations]
  )
  const nearestHospitals = useMemo(() => {
    if (!userLocation) return []
    return hospitals
      .map((hospital) => ({
        ...hospital,
        distance: distanceInKm(userLocation, hospital),
      }))
      .sort((left, right) => left.distance - right.distance)
      .slice(0, 5)
  }, [hospitals, userLocation])
  const isSimulation = summary?.mode === 'simulation' || summary?.status === 'simulation'
  const headingLabel = isSimulation
    ? (isNepali ? 'भरतपुर · नमूना मापन' : 'Bharatpur · sample readings')
    : summary?.isLive
      ? (isNepali ? 'भरतपुर · अनुगमन गरिएका स्थल' : 'Bharatpur · monitored sites')
      : copy.heading

  const findNearbyHospitals = () => {
    setLocationError('')
    setRoute(null)
    setRouteError('')
    if (!navigator.geolocation) {
      setLocationError(copy.locationUnsupported)
      return
    }

    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false)
        if (!isInBharatpur(coords.latitude, coords.longitude)) {
          setUserLocation(null)
          setLocationError(copy.outOfArea)
          return
        }
        setUserLocation({ latitude: coords.latitude, longitude: coords.longitude })
      },
      (error) => {
        setLocating(false)
        setLocationError(error.code === 1 ? copy.locationDenied : copy.locationUnavailable)
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    )
  }

  const showRoute = async (hospital) => {
    if (!userLocation) return
    setRoute(null)
    setRouteError('')
    setRouteLoadingId(hospital.id)
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 20000)

    try {
      const coordinates = `${userLocation.longitude},${userLocation.latitude};${hospital.longitude},${hospital.latitude}`
      const response = await fetch(
        `${ROUTING_URL}/${coordinates}?overview=full&geometries=geojson`,
        { signal: controller.signal }
      )
      if (!response.ok) throw new Error('Route request failed')
      const data = await response.json()
      const routeResult = data.code === 'Ok' && data.routes?.[0]
      if (!routeResult?.geometry?.coordinates?.length) throw new Error('No route found')

      setRoute({
        hospitalId: hospital.id,
        coordinates: routeResult.geometry.coordinates.map(([longitude, latitude]) => [latitude, longitude]),
        distanceKm: routeResult.distance / 1000,
        durationMinutes: Math.max(1, Math.round(routeResult.duration / 60)),
      })
    } catch (error) {
      setRouteError(error.name === 'AbortError' ? copy.routeTimeout : copy.routeError)
    } finally {
      clearTimeout(timeoutId)
      setRouteLoadingId('')
    }
  }

  const routeDistance = route
    ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(route.distanceKm)
    : ''

  return (
    <div className="map-page">
      <header className="map-page-heading">
        <div>
          <div className="map-page-kicker"><MapPin size={15} />{headingLabel}</div>
          <h1 className="page-title">{copy.mapTitle}</h1>
          <p>{copy.mapIntro}</p>
        </div>
        <div className="map-region-chip"><Radio size={15} /> {copy.heading.replace(', ', ' · ')}</div>
      </header>
      <div className="map-monitoring-status"><MonitoringStatus status={summary} loading={loading} error={monitoringError} /></div>
      {alertsError && <p className="form-error" role="status">{alertsError}</p>}
      {!loading && locations.length === 0 && <p className="map-no-sites" role="status">{isNepali ? 'भरतपुर क्षेत्रमा अनुगमन स्थल उपलब्ध छैन।' : 'No monitored sites are available in Bharatpur.'}</p>}

      <div className="map-workspace">
        <section className="map-card" aria-label={copy.mapLabel}>
          <div className="map-card-header">
            <div><span className="label">{isNepali ? 'नक्सा दृश्य' : 'MAP VIEW'}</span><strong>{isNepali ? 'अनुगमन स्थल र सेवा' : 'Sites and services'}</strong></div>
            <span className="map-site-count">{copy.siteCount(locations.length)}</span>
          </div>
          <div className="map-canvas">
            <MapContainer
              center={BHARATPUR_CENTER}
              zoom={10}
              maxBounds={BHARATPUR_BOUNDS}
              maxBoundsViscosity={1}
              style={{ height: '100%', width: '100%' }}
              aria-label={copy.mapLabel}
            >
              <FocusLocations locations={locations} />
              <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
              {locations.map((location) => {
                const alertCount = alerts.filter((alert) => alert.location?._id === location._id).length
                const isSynthetic = location.latestReading?.source === 'simulation'
                  || location.latestReading?.dataQuality?.quality === 'simulated'
                const color = isSimulation || isSynthetic
                  ? MAP_COLORS.sample
                  : alertCount
                    ? MAP_COLORS.alert
                    : MAP_COLORS.monitored
                const displayName = formatAlertLocationName(location)
                return <CircleMarker key={location._id} center={[location.latitude, location.longitude]} radius={alertCount ? 10 : 7} pathOptions={{ color, fillColor: color, fillOpacity: 0.85, weight: 2 }}>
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
              {hospitals.map((hospital) => <CircleMarker
                key={hospital.id}
                center={[hospital.latitude, hospital.longitude]}
                radius={7}
                pathOptions={{ color: MAP_COLORS.hospital, fillColor: MAP_COLORS.hospital, fillOpacity: 0.9, weight: 2 }}
              >
                <Popup><strong>{hospital.name}</strong><br />{copy.hospital} · Bharatpur</Popup>
              </CircleMarker>)}
              {userLocation && <CircleMarker
                center={[userLocation.latitude, userLocation.longitude]}
                radius={8}
                pathOptions={{ color: '#fff', fillColor: MAP_COLORS.user, fillOpacity: 1, weight: 3 }}
              >
                <Popup>{isNepali ? 'तपाईंको स्थान' : 'Your location'}</Popup>
              </CircleMarker>}
              {route && <Polyline positions={route.coordinates} pathOptions={{ color: MAP_COLORS.hospital, weight: 5 }} />}
            </MapContainer>
            <div className="map-legend" aria-label={copy.mapKey}>
              <strong>{copy.mapKey}</strong>
              <span><i style={{ background: MAP_COLORS.monitored }} />{copy.monitoredLegend}</span>
              <span><i style={{ background: MAP_COLORS.alert }} />{copy.alertLegend}</span>
              <span><i style={{ background: MAP_COLORS.sample }} />{copy.sampleLegend}</span>
              <span><i style={{ background: MAP_COLORS.hospital }} />{copy.hospitalLegend}</span>
              {userLocation && <span><i style={{ background: MAP_COLORS.user }} />{copy.userLegend}</span>}
            </div>
          </div>
        </section>

        <aside className="map-hospitals-panel">
          <div className="map-hospitals-heading">
            <span className="map-hospital-icon"><Hospital size={19} /></span>
            <div><div className="label">{isNepali ? 'आपतकालीन सेवा' : 'EMERGENCY SERVICES'}</div><h2>{copy.hospitalsTitle}</h2></div>
          </div>
          <p className="map-hospital-help">{copy.hospitalsHelp}</p>
          {hospitalsLoading && <p className="map-hospital-status" role="status">{copy.loadingHospitals}</p>}
          {!hospitalsLoading && !hospitalsError && <p className="map-hospital-status" role="status">{copy.hospitalCount(hospitals.length)}</p>}
          {hospitalsError && <div className="form-error" role="alert">
            {hospitalsError === 'timeout' ? copy.hospitalTimeout : copy.locationError}
            <button type="button" className="btn btn-secondary" onClick={() => {
              setHospitalsLoading(true)
              setHospitalsError('')
              setHospitalRetry((value) => value + 1)
            }} style={{ marginTop: 10, width: 'auto' }}>{copy.retry}</button>
          </div>}
          {!userLocation && <button type="button" className="btn btn-primary map-find-button" onClick={findNearbyHospitals} disabled={locating}>
            <MapPin size={16} />{locating ? copy.locating : copy.findHospitals}
          </button>}
          {locationError && <p className="form-error" role="alert">{locationError}</p>}
          {userLocation && nearestHospitals.length === 0 && !hospitalsLoading && !hospitalsError && <p className="map-hospital-empty" role="status">{copy.noHospitals}</p>}
          {userLocation && nearestHospitals.length > 0 && <div className="map-nearest-list">
            {nearestHospitals.map((hospital, index) => (
              <article key={hospital.id} className="map-nearest-item">
                <span className="map-nearest-rank">{String(index + 1).padStart(2, '0')}</span>
                <div className="map-nearest-details">
                  <strong>{hospital.name}</strong>
                  <span>{new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(hospital.distance)} km · straight-line</span>
                  {route?.hospitalId === hospital.id && <span className="map-route-summary" role="status">{copy.routeSummary(routeDistance, route.durationMinutes)}</span>}
                </div>
                <button
                  type="button"
                  className="map-route-button"
                  onClick={() => showRoute(hospital)}
                  disabled={Boolean(routeLoadingId)}
                >
                  {routeLoadingId === hospital.id ? copy.routing : copy.showRoute}
                </button>
              </article>
            ))}
          </div>}
          {routeError && <p className="form-error" role="alert">{routeError}</p>}
          {route && <p className="map-privacy-note"><ShieldAlert size={15} />{copy.routeDisclosure}</p>}
          {!route && userLocation && <p className="map-privacy-note">{copy.noRoute}</p>}
          <small className="map-data-credit">{copy.osmCredit}</small>
        </aside>
      </div>
    </div>
  )
}
