import { useEffect, useState } from 'react'
import { ArrowRight, BellRing } from 'lucide-react'
import { Link } from 'react-router-dom'
import { alertService } from '../../services/alertService'
import { db } from '../../offline/db'
import AlertBadge from '../../components/common/AlertBadge'
import MonitoringStatus from '../../components/common/MonitoringStatus'
import { locationService } from '../../services/locationService'
import { useLanguage } from '../../context/useLanguage'
import useSocket from '../../hooks/useSocket'
import { formatAlertLocationName } from '../../utils/alertPresentation'

export default function AlertsPage() {
  const [alerts, setAlerts] = useState([])
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [cached, setCached] = useState(false)
  const [monitoring, setMonitoring] = useState(null)
  const [monitoringError, setMonitoringError] = useState('')
  const [loadError, setLoadError] = useState('')
  const { language } = useLanguage()
  const { socket } = useSocket({ allowGuest: true })

  useEffect(() => {
    Promise.allSettled([
      alertService.list({ limit: 100 }),
      locationService.monitoringSummary(),
    ]).then(async ([alertsResult, monitoringResult]) => {
      if (alertsResult.status === 'fulfilled') {
        const next = alertsResult.value.data.data || []
        setAlerts(next)
        await db.alerts.clear()
        await db.alerts.bulkPut(next)
      } else {
        setCached(true)
        setAlerts(await db.alerts.toArray())
      }
      if (monitoringResult.status === 'fulfilled') {
        setMonitoring(monitoringResult.value.data)
      } else {
        setMonitoringError('Live monitoring status could not be checked. Empty alerts are not an all-clear.')
      }
    }).catch((error) => {
      setLoadError(error.message || 'Unable to load alerts or the offline cache.')
    }).finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (!socket) return undefined
    const onPublishedAlert = (alert) => {
      if (!alert?._id) return
      setAlerts((current) => [
        alert,
        ...current.filter((item) => item._id !== alert._id),
      ].slice(0, 100))
    }
    socket.on('alert:published', onPublishedAlert)
    return () => socket.off('alert:published', onPublishedAlert)
  }, [socket])

  const visible = alerts.filter((alert) => filter === 'all' || (['critical','high','moderate','low'].includes(filter) ? alert.severity === filter : alert.status === filter))
  const isNepali = language === 'ne'
  const isSimulation = monitoring?.status === 'simulation'
  const sectionLabel = isSimulation
    ? (isNepali ? 'नारायणी बाढी चेतावनी' : 'Narayani flood alerts')
    : monitoring?.isLive
      ? (isNepali ? 'अनुगमन चेतावनी' : 'Monitoring alerts')
      : (isNepali ? 'बाढी चेतावनी' : 'Flood alerts')
  const filterLabels = {
    all: isNepali ? 'सबै चेतावनी' : 'All alerts',
    critical: isNepali ? 'अति गम्भीर' : 'Critical',
    high: isNepali ? 'उच्च' : 'High',
    moderate: isNepali ? 'मध्यम' : 'Moderate',
    low: isNepali ? 'कम' : 'Low',
    active: isNepali ? 'सक्रिय' : 'Active',
    resolved: isNepali ? 'समाधान भएको' : 'Resolved',
  }
  const emptyTitle = filter === 'all'
    ? (isNepali ? 'हाल कुनै बाढी चेतावनी प्रकाशित छैन' : 'No flood alerts are currently published')
    : (isNepali ? 'यो छनोटसँग मेल खाने चेतावनी छैन' : 'No alerts match this filter')
  const emptyMessage = isSimulation
    ? (isNepali ? 'प्रशासकले पुष्टि गरिएको स्थानीय जानकारीका आधारमा यहाँ चेतावनी प्रकाशित गर्छन्। नमूना मापनले हालको अवस्था पुष्टि गर्दैन; स्थानीय निकायको सूचना हेर्नुहोस्।' : 'Administrators publish warnings here using confirmed local information. Sample readings cannot confirm current conditions; check local authority updates.')
    : monitoring?.isLive
      ? (isNepali ? 'सूची खाली हुनु जोखिम नभएको प्रमाण होइन। स्थानीय निकायको निर्देशन पालना गर्नुहोस्।' : 'An empty alert list is not an all-clear. Follow local authority instructions.')
      : (isNepali ? 'हालको जोखिम पुष्टि गर्न सकिँदैन। स्थानीय निकायको निर्देशन पालना गर्नुहोस्।' : 'Current conditions cannot be confirmed. Follow local authority instructions.')

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
        <div><div className="label">{sectionLabel}</div><h1 className="page-title" style={{ marginTop: 7 }}>{isNepali ? 'बाढी चेतावनी' : 'Flood alerts'}</h1></div>
        {cached && <div className="badge badge-moderate" role="status">Cached - may be outdated</div>}
      </div>
      {isSimulation && <p className="muted" role="note">{isNepali ? 'नारायणीका नमूना मापन कृत्रिम हुन्। प्रशासकले चेतावनी छुट्टै जारी गर्छन्।' : 'Narayani readings are synthetic. Administrators publish alerts independently.'}</p>}
      {(!isSimulation || loading) && <MonitoringStatus status={monitoring} loading={loading} error={monitoringError} />}
      {loadError && <div className="form-error" role="alert">{loadError}</div>}
      <div className="alert-filter-list" aria-label={isNepali ? 'चेतावनी फिल्टर' : 'Alert filters'}>
        {['all','critical','high','moderate','low','active','resolved'].map((value) => <button key={value} type="button" aria-pressed={filter === value} className={`btn ${filter === value ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setFilter(value)}>{filterLabels[value]}</button>)}
      </div>
      {loading ? <div className="skeleton" style={{ height: 220 }} /> : visible.length === 0 ? (
        <section className="alert-empty-card surface" role="status" aria-live="polite">
          <div className="alert-empty-icon"><BellRing size={20} aria-hidden="true" /></div>
          <div>
            <div className="label">{isNepali ? 'चेतावनी अवस्था' : 'Public alerts'}</div>
            <h2>{emptyTitle}</h2>
            <p>{emptyMessage}</p>
            <Link to="/map">{isNepali ? 'नक्सामा स्थल हेर्नुहोस्' : 'View locations'} <ArrowRight size={16} /></Link>
          </div>
        </section>
      ) : <div style={{ display: 'grid', gap: 10 }}>
        {visible.map((alert) => <Link to={`/alerts/${alert._id}`} key={alert._id} className="surface surface-hover" style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, padding: 16, color: 'inherit', textDecoration: 'none' }}>
          <div><div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}><AlertBadge severity={alert.severity} /><span className="badge">{alert.source === 'admin' ? 'Admin-issued' : 'Automated'}</span><span className="badge badge-low">{alert.status}</span></div><h2 style={{ margin: '10px 0 6px', fontSize: '1.1rem' }}>{alert.title}</h2><p className="muted" style={{ margin: 0 }}>{formatAlertLocationName(alert.location)} · {alert.location?.district || ''}</p><p style={{ margin: '8px 0 0', color: '#b8ccd8', fontSize: '.9rem' }}>{alert.description}</p></div>
          <div style={{ textAlign: 'right', color: '#91aabd', fontSize: '.78rem' }}>{alert.generatedAt ? new Date(alert.generatedAt).toLocaleString() : 'No generation time'}</div>
        </Link>)}
      </div>}
    </div>
  )
}
