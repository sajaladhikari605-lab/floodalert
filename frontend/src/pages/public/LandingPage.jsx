import { ArrowRight, BellRing, CheckCircle2, MapPin, Radio, ShieldAlert, WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { alertService } from '../../services/alertService'
import MonitoringStatus from '../../components/common/MonitoringStatus'
import { locationService } from '../../services/locationService'
import AlertBadge from '../../components/common/AlertBadge'
import { useLanguage } from '../../context/useLanguage'
import { useAuth } from '../../context/AuthContext'
import { formatAlertLocationName } from '../../utils/alertPresentation'
import useSocket from '../../hooks/useSocket'

const nepaliInstructions = [
  'स्थानीय अधिकारी तथा आपतकालीन सेवाका निर्देशन पालना गर्नुहोस्।',
  'पानी बढिरहेको छ वा सुरक्षित स्थानमा जान निर्देशन दिइएको छ भने अग्लो ठाउँमा जानुहोस्।',
  'बाढीको पानीमा नहिँड्नुहोस्, नतर्नुहोस् र सवारी नचलाउनुहोस्।',
  'नदी, नाला र डुबान भएका सडकबाट टाढा रहनुहोस्।',
  'फस्नुभयो भने सुरक्षित अग्लो ठाउँमा जानुहोस् र सम्भव भए स्थानीय आपतकालीन सेवामा सम्पर्क गर्नुहोस्।',
]

export default function LandingPage() {
  const { language } = useLanguage()
  const { isAuthenticated } = useAuth()
  const { socket } = useSocket({ allowGuest: true })
  const [alerts, setAlerts] = useState([])
  const [monitoring, setMonitoring] = useState(null)
  const [instructions, setInstructions] = useState([])
  const [loading, setLoading] = useState(true)
  const [alertsError, setAlertsError] = useState('')
  const [monitoringError, setMonitoringError] = useState('')
  const [instructionsError, setInstructionsError] = useState('')

  useEffect(() => {
    Promise.allSettled([
      alertService.active({ limit: 3 }),
      locationService.monitoringSummary(),
      alertService.instructions(),
    ]).then(([alertResult, monitoringResult, instructionsResult]) => {
      if (alertResult.status === 'fulfilled') {
        setAlerts(alertResult.value.data.data || [])
      } else {
        setAlertsError('Alert service could not be reached. Do not assume there is no flood risk.')
      }
      if (monitoringResult.status === 'fulfilled') {
        setMonitoring(monitoringResult.value.data)
      } else {
        setMonitoringError('Live monitoring could not be verified. Do not treat an empty alert list as an all-clear.')
      }
      if (instructionsResult.status === 'fulfilled') {
        setInstructions(instructionsResult.value.data.instructions || [])
      } else {
        setInstructionsError('Safety guidance could not be loaded. Follow local authority instructions.')
      }
    }).finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (!socket) return undefined
    const onPublishedAlert = (alert) => {
      if (!alert?._id) return
      setAlerts((current) => {
        const remaining = current.filter((item) => item._id !== alert._id)
        if (alert.status !== 'active' || new Date(alert.expiresAt).getTime() <= Date.now()) {
          return remaining
        }
        return [alert, ...remaining].slice(0, 3)
      })
    }
    socket.on('alert:published', onPublishedAlert)
    return () => socket.off('alert:published', onPublishedAlert)
  }, [socket])

  const isNepali = language === 'ne'
  const isSimulation = monitoring?.status === 'simulation'
  const hasLiveMonitoring = monitoring?.isLive === true
  const heroCopy = isNepali
    ? isSimulation
      ? 'नारायणीको नमूना स्थलमा कृत्रिम मापन प्रयोग गरिएको छ। आजको नदी अवस्था जान्न स्थानीय सूचना हेर्नुहोस्।'
      : 'चेतावनी हेर्नुहोस्, अनुगमन स्थल जाँच्नुहोस् र स्थानीय जानकारी साझा गर्नुहोस्।'
    : isSimulation
      ? 'The Narayani sample site uses synthetic readings. Check local authority updates for current river conditions.'
      : 'Check alerts, review monitored river sites, and share local observations.'
  const howItWorks = isSimulation
    ? [
      [Radio, isNepali ? 'मापन हेर्नुहोस्' : 'Review readings', isNepali ? 'नारायणीको नमूना स्थल र कृत्रिम मापन जाँच्नुहोस्।' : 'Review the Narayani sample site and its synthetic readings.'],
      [BellRing, isNepali ? 'चेतावनी जाँच्नुहोस्' : 'Check alerts', isNepali ? 'प्रशासकले पुष्टि गरिएको स्थानीय जानकारीका आधारमा चेतावनी जारी गर्छन्।' : 'Administrators publish warnings based on confirmed local information.'],
      [ShieldAlert, isNepali ? 'जानकारी साझा गर्नुहोस्' : 'Share an update', isNepali ? 'साझा च्याट वा प्रशासकबाट समीक्षा हुने रिपोर्ट प्रयोग गर्नुहोस्।' : 'Use the shared chat or submit a report for admin review.'],
    ]
    : [
      [Radio, isNepali ? 'मापन जाँच्नुहोस्' : 'Review readings', isNepali ? 'स्रोत र मापनको समयसहित स्थलको अवस्था हेर्नुहोस्।' : 'Review site readings together with their source and timestamp.'],
      [BellRing, isNepali ? 'चेतावनी हेर्नुहोस्' : 'Check alerts', isNepali ? 'जारी गरिएका चेतावनी र तिनको स्थान जाँच्नुहोस्।' : 'Check issued alerts and the locations they cover.'],
      [ShieldAlert, isNepali ? 'अवलोकन साझा गर्नुहोस्' : 'Share an observation', isNepali ? 'समुदाय रिपोर्ट प्रशासकले समीक्षा गरेपछि मात्र प्रमाणित हुन्छ।' : 'Community reports are reviewed by an administrator before verification.'],
    ]
  const featureItems = [
    [MapPin, isNepali ? 'नक्सामा अनुगमन स्थल' : 'Monitored sites on a map'],
    [BellRing, isNepali ? 'स्थलअनुसार चेतावनी' : 'Location-specific alerts'],
    [WifiOff, isNepali ? 'अफलाइन रिपोर्ट कतार' : 'Offline report queue'],
    [CheckCircle2, isNepali ? 'प्रशासकबाट समीक्षा हुने रिपोर्ट' : 'Admin-reviewed reports'],
  ]

  return (
    <main>
      <section style={{ maxWidth: 1180, margin: 'auto', minHeight: 520, padding: '72px 20px 54px', display: 'grid', gridTemplateColumns: 'minmax(0,1.15fr) minmax(300px,.85fr)', gap: 42, alignItems: 'center' }}>
        <div>
          <div className="badge" style={{ color: '#f3d68c', background: 'rgba(224,178,42,.10)', borderColor: 'rgba(224,178,42,.28)' }}><Radio size={14} /> {isSimulation ? (isNepali ? 'नारायणी नमूना स्थल · चितवन' : 'Narayani sample site · Chitwan') : (isNepali ? 'नेपालका लागि बाढी जानकारी' : 'Flood information for Nepal')}</div>
          <h1 style={{ margin: '18px 0 16px', color: '#f5fbff', fontSize: 'clamp(2.5rem,6vw,4.6rem)', lineHeight: .98, letterSpacing: '-0.055em', maxWidth: 760 }}>{isNepali ? <>बाढीसम्बन्धी जानकारी<br /><span style={{ color: '#35baf2' }}>एकै ठाउँमा।</span></> : <>Flood information<br /><span style={{ color: '#35baf2' }}>in one place.</span></>}</h1>
          <p style={{ color: '#a7bdcb', maxWidth: 650, fontSize: 'clamp(1rem,2vw,1.17rem)', lineHeight: 1.7 }}>{heroCopy}</p>
          <div style={{ display: 'flex', gap: 10, marginTop: 28, flexWrap: 'wrap' }}>
            <Link className="btn btn-primary" to="/alerts">{isNepali ? 'चेतावनी हेर्नुहोस्' : 'Check alerts'} <ArrowRight size={17} /></Link>
            <Link className="btn btn-secondary" to="/chat">{isNepali ? 'समुदाय च्याट' : 'Community chat'}</Link>
            <Link className="btn btn-secondary" to={isAuthenticated ? '/report' : '/login'}>{isAuthenticated ? (isNepali ? 'बाढी रिपोर्ट गर्नुहोस्' : 'Report flooding') : (isNepali ? 'रिपोर्ट गर्न लगइन' : 'Sign in to report')}</Link>
          </div>
        </div>
        <div className="surface" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div><div className="label">{isNepali ? 'अहिलेको अवस्था' : 'Current status'}</div><h2 style={{ margin: '5px 0 0', fontSize: '1.1rem' }}>{isNepali ? 'बाढी चेतावनी' : 'Flood alerts'}</h2></div>
          </div>
          {loading && <div className="skeleton" style={{ height: 210 }} />}
          {!loading && <MonitoringStatus status={monitoring} error={monitoringError} />}
          {!loading && alertsError && <div className="form-error" role="alert">{alertsError}</div>}
          {!loading && !alertsError && alerts.length === 0 && (
            <div className="empty-state">
              {isSimulation
                ? (isNepali ? 'अहिले कुनै प्रशासकीय चेतावनी प्रकाशित छैन। नमूना मापनले हालको जोखिम पुष्टि गर्दैन; स्थानीय निकायको सूचना हेर्नुहोस्।' : 'No administrator alerts are currently published. Sample readings cannot confirm current risk; check local authority updates.')
                : hasLiveMonitoring
                  ? (isNepali ? 'हालका अनुगमन मापनबाट सक्रिय चेतावनी छैन।' : 'No active alerts are reported by current monitored readings.')
                  : (isNepali ? 'अहिले कुनै चेतावनी प्रकाशित छैन। हालको जोखिम पुष्टि गर्न सकिँदैन; स्थानीय निकायको निर्देशन पालना गर्नुहोस्।' : 'No public alerts are currently published. Current conditions cannot be confirmed; follow local authority instructions.')}
            </div>
          )}
          {!loading && alerts.map((alert) => (
            <Link to={`/alerts/${alert._id}`} key={alert._id} style={{ display: 'grid', gap: 7, color: 'inherit', textDecoration: 'none', borderTop: '1px solid var(--border)', padding: '13px 2px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}><strong>{alert.title}</strong><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}><span className="badge">{alert.source === 'admin' ? 'Admin-issued' : 'Automated'}</span><AlertBadge severity={alert.severity} /></div></div>
              <span className="muted" style={{ fontSize: '.85rem' }}>{formatAlertLocationName(alert.location)} · {alert.location?.district || ''}</span>
            </Link>
          ))}
        </div>
      </section>

      <section style={{ maxWidth: 1180, margin: 'auto', padding: '28px 20px' }}>
        <div className="surface" style={{ padding: 22 }}>
          <div className="label">{isNepali ? 'सामान्य सुरक्षा जानकारी' : 'General safety guidance'}</div>
          <h2 style={{ margin: '7px 0 12px' }}>{language === 'ne' ? 'अहिले बाढी आइरहेको छ भने' : 'If flooding is happening now'}</h2>
          {instructionsError && <p className="muted" role="status">{isNepali ? 'सुरक्षा जानकारी उपलब्ध भएन। स्थानीय निकायको निर्देशन पालना गर्नुहोस्।' : instructionsError}</p>}
          {(isNepali ? nepaliInstructions : instructions).length > 0 && (
            <>
              <ul style={{ paddingLeft: 22, lineHeight: 1.8 }}>
                {(isNepali ? nepaliInstructions : instructions).map((instruction) => <li key={instruction}>{instruction}</li>)}
              </ul>
              <p className="muted" style={{ marginBottom: 0 }}>
                {isNepali
                  ? 'यो सामान्य जानकारी हो; स्थानीय निकाय तथा आपतकालीन सेवाको निर्देशन पालना गर्नुहोस्।'
                  : 'General guidance only; follow your local authorities and emergency services.'}
              </p>
            </>
          )}
        </div>
      </section>

      <section id="how-it-works" style={{ borderTop: '1px solid var(--border)', background: 'rgba(13,33,50,.38)' }}>
        <div style={{ maxWidth: 1180, margin: 'auto', padding: '64px 20px' }}>
          <div style={{ marginBottom: 28 }}><div className="label">{isNepali ? 'कसरी प्रयोग गर्ने' : 'Using this service'}</div><h2 style={{ fontSize: 'clamp(1.7rem,4vw,2.5rem)', margin: '8px 0' }}>{isNepali ? 'तीन उपयोगी कदम' : 'Three practical steps'}</h2></div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 14 }}>
            {howItWorks.map(([Icon, title, text]) => <article className="surface" key={title} style={{ padding: 22 }}><Icon color="#35baf2" /><h3 style={{ margin: '14px 0 8px' }}>{title}</h3><p className="muted" style={{ lineHeight: 1.7 }}>{text}</p></article>)}
          </div>
        </div>
      </section>

      <section style={{ maxWidth: 1180, margin: 'auto', padding: '64px 20px' }}>
        <div className="landing-feature-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 14 }}>
          {featureItems.map(([Icon, text]) => <div className="surface" key={text} style={{ padding: 18, display: 'flex', alignItems: 'center', gap: 10 }}><Icon size={20} color="#35baf2" /><strong>{text}</strong></div>)}
        </div>
      </section>

      <footer style={{ borderTop: '1px solid var(--border)', padding: '28px 20px', color: '#91aabd', textAlign: 'center' }}>{isNepali ? 'नेपाल बाढी सचेतना · बाढी सूचना र समुदायको अवलोकन' : 'Nepal Flood Alert · Flood information and community observations'}</footer>
      <style>{`@media (max-width: 900px) { main section:first-child { grid-template-columns: 1fr !important; } main section:nth-child(2) div > div:last-child, main section:nth-child(3) div { grid-template-columns: repeat(2,minmax(0,1fr)) !important; } } @media (max-width: 540px) { main section:nth-child(2) div > div:last-child, main section:nth-child(3) div { grid-template-columns: 1fr !important; } }`}</style>
    </main>
  )
}
