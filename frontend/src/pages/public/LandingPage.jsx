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
    <main className="landing-page">
      <section className="landing-hero">
        <div className="landing-hero-copy">
          <div className="landing-eyebrow"><span className="landing-eyebrow-dot" />{isSimulation ? (isNepali ? 'नारायणी नमूना स्थल · चितवन' : 'Narayani sample site · Chitwan') : (isNepali ? 'नेपालका लागि बाढी जानकारी' : 'Flood information for Nepal')}</div>
          <h1>{isNepali ? <>बाढीसम्बन्धी जानकारी <span>एकै ठाउँमा।</span></> : <>Know the risk.<br /><span>Act early.</span></>}</h1>
          <p>{heroCopy}</p>
          <div className="landing-hero-actions">
            <Link className="btn btn-primary" to="/alerts">{isNepali ? 'चेतावनी हेर्नुहोस्' : 'View flood alerts'} <ArrowRight size={17} /></Link>
            <Link className="btn btn-secondary" to={isAuthenticated ? '/report' : '/chat'}>{isAuthenticated ? (isNepali ? 'बाढी रिपोर्ट गर्नुहोस्' : 'Report flooding') : (isNepali ? 'च्याटका लागि लगइन' : 'Sign in to chat')}</Link>
          </div>
          <div className="landing-trust-note">
            <ShieldAlert size={16} />
            <span>{isNepali ? 'सुरक्षा जानकारी स्थानीय निकायको निर्देशनको विकल्प होइन।' : 'Use alongside guidance from your local authorities.'}</span>
          </div>
        </div>

        <div className="landing-status-card">
          <div className="landing-river-art" aria-hidden="true">
            <div className="landing-art-caption"><span>NEPAL · RIVER WATCH</span><span className="landing-art-mark"><Radio size={13} /> BASIN OVERVIEW</span></div>
            <svg viewBox="0 0 600 250" role="presentation" focusable="false">
              <path className="topography-line" d="M-20 70C75 8 125 130 226 75S385 24 470 80s118 55 158 12" />
              <path className="topography-line" d="M-15 105C76 43 126 165 228 110S385 59 470 115s118 55 158 12" />
              <path className="topography-line" d="M-10 140C81 78 131 200 233 145S390 94 475 150s118 55 158 12" />
              <path className="topography-line" d="M-5 175C86 113 136 235 238 180S395 129 480 185s118 55 158 12" />
              <path className="river-line-shadow" d="M-10 205C80 176 135 87 229 118s146 79 222 36 112-86 162-67" />
              <path className="river-line" d="M-10 205C80 176 135 87 229 118s146 79 222 36 112-86 162-67" />
              <circle className="river-point" cx="230" cy="118" r="7" />
              <circle className="river-point river-point-secondary" cx="450" cy="154" r="5" />
            </svg>
            <div className="landing-art-location"><MapPin size={14} /> {isSimulation ? 'Narayani · Chitwan' : (isNepali ? 'स्थानीय अवलोकन' : 'Local observations')}</div>
          </div>
          <div className="landing-status-content">
            <div className="landing-status-heading">
              <div><div className="label">{isNepali ? 'अनुगमनको अवस्था' : 'MONITORING STATUS'}</div><h2>{isNepali ? 'अहिलेको अवस्था' : 'At a glance'}</h2></div>
              <Link to="/monitoring" aria-label={isNepali ? 'अनुगमन विवरण हेर्नुहोस्' : 'View monitoring details'}><ArrowRight size={18} /></Link>
            </div>
            {loading && <div className="skeleton" style={{ height: 120 }} />}
            {!loading && <MonitoringStatus status={monitoring} error={monitoringError} />}
            {!loading && alertsError && <div className="form-error" role="alert">{alertsError}</div>}
            {!loading && !alertsError && alerts.length === 0 && (
              <div className="landing-alert-empty">
                <span className="landing-alert-empty-icon"><BellRing size={17} /></span>
                <p>{isSimulation
                  ? (isNepali ? 'कुनै प्रशासकीय चेतावनी प्रकाशित छैन। नमूना मापनले हालको जोखिम पुष्टि गर्दैन; स्थानीय निकायको सूचना हेर्नुहोस्।' : 'No official alerts are published. Sample readings cannot confirm current risk; check local authority updates.')
                  : hasLiveMonitoring
                    ? (isNepali ? 'हालका अनुगमन मापनबाट सक्रिय चेतावनी छैन।' : 'No active alerts are reported by current monitored readings.')
                    : (isNepali ? 'हालको जोखिम पुष्टि गर्न सकिँदैन। स्थानीय निकायको निर्देशन पालना गर्नुहोस्।' : 'Current conditions cannot be confirmed. Follow local authority guidance.')}</p>
              </div>
            )}
            {!loading && alerts.map((alert) => (
              <Link to={`/alerts/${alert._id}`} key={alert._id} className="landing-alert-link">
                <div><strong>{alert.title}</strong><span>{formatAlertLocationName(alert.location)} · {alert.location?.district || ''}</span></div>
                <AlertBadge severity={alert.severity} />
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="landing-safety-section">
        <div className="landing-section-heading">
          <div><div className="label">{isNepali ? 'सुरक्षा जानकारी' : 'BE PREPARED'}</div><h2>{isNepali ? 'बाढी आइरहेको छ भने' : 'If flooding is happening now'}</h2></div>
          <p>{isNepali ? 'सुरक्षित रहन यी कदम चाल्नुहोस्।' : 'A few important steps to help keep you safe.'}</p>
        </div>
        <div className="landing-safety-card">
          <div className="landing-safety-intro">
            <span className="landing-safety-icon"><ShieldAlert size={23} /></span>
            <h3>{isNepali ? 'पहिले आफ्नो सुरक्षा' : 'Your safety comes first'}</h3>
            <p>{isNepali ? 'स्थानीय निकाय तथा आपतकालीन सेवाको निर्देशन पालना गर्नुहोस्।' : 'Follow instructions from local authorities and emergency services.'}</p>
            <div className="landing-guidance-note">{isNepali ? 'सामान्य जानकारी मात्र' : 'General guidance only'}</div>
          </div>
          <div className="landing-safety-list">
            {instructionsError && <p className="muted" role="status">{isNepali ? 'सुरक्षा जानकारी उपलब्ध भएन। स्थानीय निकायको निर्देशन पालना गर्नुहोस्।' : instructionsError}</p>}
            {(isNepali ? nepaliInstructions : instructions).map((instruction, index) => (
              <div className="landing-safety-item" key={instruction}><span>{String(index + 1).padStart(2, '0')}</span><p>{instruction}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="landing-steps-section" id="how-it-works">
        <div className="landing-section-heading">
          <div><div className="label">{isNepali ? 'कसरी प्रयोग गर्ने' : 'A SIMPLE WAY TO STAY INFORMED'}</div><h2>{isNepali ? 'तीन उपयोगी कदम' : 'Information that helps you act'}</h2></div>
          <p>{isNepali ? 'जाँच्नुहोस्, बुझ्नुहोस् र साझा गर्नुहोस्।' : 'Check what is happening, understand the situation, and share what you see.'}</p>
        </div>
        <div className="landing-steps-grid">
          {howItWorks.map(([Icon, title, text], index) => <article className="landing-step-card" key={title}><div className="landing-step-top"><span>0{index + 1}</span><Icon size={20} /></div><h3>{title}</h3><p>{text}</p></article>)}
        </div>
      </section>

      <section className="landing-features">
        <div className="landing-section-heading">
          <div><div className="label">{isNepali ? 'समुदायका लागि बनाइएको' : 'MADE FOR LOCAL COMMUNITIES'}</div><h2>{isNepali ? 'स्थानीय जानकारी, उपयोगी उपकरण' : 'Useful tools, built around local needs'}</h2></div>
        </div>
        <div className="landing-feature-grid">
          {featureItems.map(([Icon, text]) => <div className="landing-feature-item" key={text}><span><Icon size={19} /></span><strong>{text}</strong></div>)}
        </div>
      </section>

      <section className="landing-community-cta">
        <div><div className="label">{isNepali ? 'समुदायको जानकारी महत्त्वपूर्ण छ' : 'COMMUNITY-LED INFORMATION'}</div><h2>{isNepali ? 'आफ्नो क्षेत्रको अवस्था साझा गर्नुहोस्।' : 'Your local knowledge matters.'}</h2><p>{isNepali ? 'अवलोकन साझा गर्नुहोस् वा समुदायसँग जोडिनुहोस्।' : 'Share an observation for review or connect with the community.'}</p></div>
        <div className="landing-community-actions"><Link className="btn btn-primary" to={isAuthenticated ? '/report' : '/login'}>{isNepali ? 'रिपोर्ट गर्नुहोस्' : 'Report flooding'} <ArrowRight size={17} /></Link><Link className="btn btn-secondary" to="/chat">{isNepali ? 'च्याटका लागि लगइन' : (isAuthenticated ? 'Join the community chat' : 'Sign in to chat')}</Link></div>
      </section>

      <footer className="landing-footer">
        <div>{isNepali ? 'नेपाल बाढी सचेतना · बाढी सूचना र समुदायको अवलोकन' : 'Nepal Flood Alert · Flood information and community observations'}</div>
        <div className="landing-footer-credit">{isNepali ? 'HWBT टोलीद्वारा एप' : 'App by HWBT team'}</div>
      </footer>
    </main>
  )
}
