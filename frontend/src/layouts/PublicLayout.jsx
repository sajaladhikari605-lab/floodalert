import { Droplets, Home, Map, Menu, MessageCircle, Radar, TriangleAlert, FileText, LogIn, UserPlus, LayoutDashboard, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import LanguageSelect from '../components/common/LanguageSelect'
import { useLanguage } from '../context/useLanguage'

export default function PublicLayout() {
  const [open, setOpen] = useState(false)
  const { isAuthenticated, user } = useAuth()
  const { language } = useLanguage()
  const chatLabel = language === 'ne'
    ? (isAuthenticated ? 'आपतकालीन च्याट' : 'च्याटका लागि लगइन')
    : (isAuthenticated ? 'Emergency chat' : 'Sign in to chat')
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
    <div className="app-shell public-shell" style={{ display: 'grid', gridTemplateColumns: '220px minmax(0, 1fr)', minHeight: '100vh' }}>
      <aside className="public-sidebar" style={{ height: '100vh', position: 'sticky', top: 0, borderRight: '1px solid var(--border)', background: '#fffefa', padding: 16, display: 'flex', flexDirection: 'column' }}>
        <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 9, color: '#202720', textDecoration: 'none', fontWeight: 850, padding: '6px 6px 18px' }}>
          <span style={{ width: 36, height: 36, borderRadius: 8, background: '#246b57', display: 'grid', placeItems: 'center', color: '#fff', flex: '0 0 auto' }}><Droplets size={19} /></span>
          <span>Flood Alert Nepal</span>
        </Link>
        <nav style={{ display: 'grid', gap: 4 }}>
          <NavLink to="/" end className="public-sidebar-link"><Home size={17} /> Home</NavLink>
          <NavLink to="/alerts" className="public-sidebar-link"><TriangleAlert size={17} /> Alerts</NavLink>
          <NavLink to="/map" className="public-sidebar-link"><Map size={17} /> Map</NavLink>
          <NavLink to="/monitoring" className="public-sidebar-link"><Radar size={17} /> Monitoring</NavLink>
          <NavLink to="/chat" className="public-sidebar-link"><MessageCircle size={17} /> {chatLabel}</NavLink>
          {isAuthenticated
            ? <>
                <NavLink to="/report" className="public-sidebar-link"><FileText size={17} /> {reportLabel}</NavLink>
                <NavLink to={user?.userRole === 'admin' ? '/admin' : '/dashboard'} className="public-sidebar-link"><LayoutDashboard size={17} /> {dashboardLabel}</NavLink>
              </>
            : <>
                <NavLink to="/login" className="public-sidebar-link"><LogIn size={17} /> {signInButtonLabel}</NavLink>
                <NavLink to="/register" className="public-sidebar-link"><UserPlus size={17} /> {createAccountLabel}</NavLink>
              </>}
        </nav>
        <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--border)' }}>
          <LanguageSelect />
        </div>
      </aside>
      <div className="public-content" style={{ minWidth: 0 }}>
        <header className="public-mobile-header" style={{ height: 60, borderBottom: '1px solid var(--border)', background: 'rgba(255,254,250,.96)', display: 'none', alignItems: 'center', justifyContent: 'space-between', padding: '0 12px', position: 'sticky', top: 0, zIndex: 50 }}>
          <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#202720', textDecoration: 'none', fontWeight: 850 }}>
            <span style={{ width: 34, height: 34, borderRadius: 8, background: '#246b57', display: 'grid', placeItems: 'center', color: '#fff' }}><Droplets size={18} /></span>
            Flood Alert
          </Link>
          <button className="btn btn-secondary" style={{ width: 44, minWidth: 44, height: 44, padding: 0 }} aria-label={menuLabel} aria-expanded={open} onClick={() => setOpen(true)}>
            <Menu size={19} />
          </button>
        </header>
        <Outlet />
      </div>
      {open && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 80, background: '#f3f1eb', color: '#202720', padding: 20 }}>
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
      <style>{`
        .public-sidebar-link {
          display: flex;
          align-items: center;
          gap: 10px;
          min-height: 44px;
          padding: 0 10px;
          border-radius: 8px;
          color: #687269;
          text-decoration: none;
          font-weight: 720;
        }
        .public-sidebar-link:hover {
          background: #f3f5ef;
          color: #202720;
        }
        .public-sidebar-link.active {
          color: #174737;
          background: #edf3ed;
          box-shadow: inset 3px 0 0 #246b57;
        }
        @media (max-width: 820px) {
          .public-shell { grid-template-columns: 1fr !important; }
          .public-sidebar { display: none !important; }
          .public-mobile-header { display: flex !important; }
        }
      `}</style>
    </div>
  )
}
