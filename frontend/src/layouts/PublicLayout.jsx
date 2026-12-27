import { Droplets, Menu, MessageCircle, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import LanguageSelect from '../components/common/LanguageSelect'
import { useLanguage } from '../context/useLanguage'

export default function PublicLayout() {
  const [open, setOpen] = useState(false)
  const { isAuthenticated, user } = useAuth()
  const { language } = useLanguage()
  const chatLabel = language === 'ne' ? 'आपतकालीन च्याट' : 'Emergency chat'
  const reportLabel = language === 'ne' ? 'बाढीको रिपोर्ट गर्नुहोस्' : 'Report flooding'
  const signInButtonLabel = language === 'ne' ? 'लगइन' : 'Sign in'
  const createAccountLabel = language === 'ne' ? 'खाता खोल्नुहोस्' : 'Create account'
  const dashboardLabel = language === 'ne' ? 'ड्यासबोर्ड खोल्नुहोस्' : 'Open dashboard'
  const menuLabel = language === 'ne' ? 'मेनु खोल्नुहोस्' : 'Open menu'
  const closeMenuLabel = language === 'ne' ? 'मेनु बन्द गर्नुहोस्' : 'Close menu'
  useEffect(() => {
    if (!open) return undefined
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [open])
  return (
    <div className="app-shell">
      <header style={{ height: 68, borderBottom: '1px solid var(--border)', background: 'rgba(7,21,33,.94)', position: 'sticky', top: 0, zIndex: 50 }}>
        <nav style={{ maxWidth: 1180, height: '100%', margin: 'auto', padding: '0 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#f4f9fc', textDecoration: 'none', fontWeight: 850 }}>
            <span style={{ width: 38, height: 38, borderRadius: 10, background: '#12688e', display: 'grid', placeItems: 'center' }}><Droplets size={21} /></span>
            Flood Alert Nepal
          </Link>
          <button className="btn btn-secondary" style={{ display: open ? 'none' : 'grid', placeItems: 'center', width: 46, padding: 0 }} aria-label={menuLabel} aria-expanded={open} onClick={() => setOpen(true)}>
            <Menu size={19} />
          </button>
          <div className="public-links" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <LanguageSelect />
            <Link className="btn btn-secondary" to="/alerts">{language === 'ne' ? 'चेतावनी' : 'Alerts'}</Link>
            <Link className="btn btn-secondary" to="/map">{language === 'ne' ? 'नक्सा' : 'Map'}</Link>
            <Link className="btn btn-secondary" to="/monitoring">{language === 'ne' ? 'अनुगमन' : 'Monitoring'}</Link>
            <Link className="btn btn-secondary" to="/chat"><MessageCircle size={16} />{chatLabel}</Link>
            <a className="btn btn-secondary" href="/#how-it-works">{language === 'ne' ? 'कसरी काम गर्छ' : 'How it works'}</a>
            {isAuthenticated
              ? <><Link className="btn btn-secondary" to="/report">{reportLabel}</Link><Link className="btn btn-primary" to={user?.userRole === 'admin' ? '/admin' : '/dashboard'}>{dashboardLabel}</Link></>
              : <><Link className="btn btn-secondary" to="/login">{signInButtonLabel}</Link><Link className="btn btn-primary" to="/register">{createAccountLabel}</Link></>}
          </div>
        </nav>
      </header>
      {open && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 80, background: '#071521', padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button className="btn btn-secondary" onClick={() => setOpen(false)} aria-label={closeMenuLabel}><X /></button></div>
          <div style={{ display: 'grid', gap: 12, marginTop: 24 }}>
            <LanguageSelect />
            <Link className="btn btn-secondary" to="/alerts" onClick={() => setOpen(false)}>{language === 'ne' ? 'बाढी चेतावनी' : 'Flood alerts'}</Link>
            <Link className="btn btn-secondary" to="/map" onClick={() => setOpen(false)}>{language === 'ne' ? 'नक्सा' : 'Map'}</Link>
            <Link className="btn btn-secondary" to="/monitoring" onClick={() => setOpen(false)}>{language === 'ne' ? 'अनुगमन' : 'Monitoring'}</Link>
            <Link className="btn btn-secondary" to="/chat" onClick={() => setOpen(false)}><MessageCircle size={17} />{chatLabel}</Link>
            <a className="btn btn-secondary" href="/#how-it-works" onClick={() => setOpen(false)}>{language === 'ne' ? 'कसरी काम गर्छ' : 'How it works'}</a>
            {isAuthenticated
              ? <><Link className="btn btn-secondary" to="/report" onClick={() => setOpen(false)}>{reportLabel}</Link><Link className="btn btn-primary" to={user?.userRole === 'admin' ? '/admin' : '/dashboard'} onClick={() => setOpen(false)}>{dashboardLabel}</Link></>
              : <><Link className="btn btn-secondary" to="/login" onClick={() => setOpen(false)}>{signInButtonLabel}</Link><Link className="btn btn-primary" to="/register" onClick={() => setOpen(false)}>{createAccountLabel}</Link></>}
          </div>
        </div>
      )}
      <Outlet />
      <style>{`@media (max-width: 1200px) { .public-links { display: none !important; } } @media (min-width: 1201px) { nav > button { display: none !important; } }`}</style>
    </div>
  )
}
