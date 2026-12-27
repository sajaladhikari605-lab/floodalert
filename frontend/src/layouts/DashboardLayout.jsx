import { Bell, ChevronLeft, Droplets, LayoutDashboard, Map, Menu, MessageCircle, Radar, TriangleAlert, UserRound, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import ConnectionIndicator from '../components/common/ConnectionIndicator'
import LanguageSelect from '../components/common/LanguageSelect'

const items = [
  ['Dashboard', '/dashboard', LayoutDashboard],
  ['Flood alerts', '/alerts', TriangleAlert],
  ['Monitoring', '/monitoring', Radar],
  ['Map', '/map', Map],
  ['Report flooding', '/report', Droplets],
  ['Notifications', '/notifications', Bell],
  ['Chat', '/chat', MessageCircle],
]

export default function DashboardLayout() {
  const { user, logout } = useAuth()
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  useEffect(() => {
    if (!mobileNavOpen) return undefined
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setMobileNavOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [mobileNavOpen])

  return (
    <div className="app-shell" style={{ display: 'grid', gridTemplateColumns: '238px minmax(0, 1fr)' }}>
      <aside style={{ height: '100vh', position: 'sticky', top: 0, borderRight: '1px solid var(--border)', background: '#fffefa', padding: 16, display: 'flex', flexDirection: 'column' }} className="dashboard-sidebar">
        <NavLink to="/dashboard" style={{ display: 'flex', alignItems: 'center', gap: 9, color: '#202720', textDecoration: 'none', fontWeight: 850, padding: '8px 6px 20px' }}>
          <span style={{ width: 36, height: 36, borderRadius: 8, background: '#246b57', color: '#fff', display: 'grid', placeItems: 'center' }}><Droplets size={19} /></span>
          Flood Alert
        </NavLink>
        <nav style={{ display: 'grid', gap: 4 }}>
          {items.map(([label, path, Icon]) => (
            <NavLink key={path} to={path} title={label} aria-label={label} style={({ isActive }) => ({ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, borderRadius: 9, padding: '0 10px', color: isActive ? '#eaf8ff' : '#91aabd', background: isActive ? 'rgba(53,186,242,.12)' : 'transparent', textDecoration: 'none', fontWeight: 720 })}>
              <Icon size={17} /> {label}
            </NavLink>
          ))}
        </nav>
        <div style={{ marginTop: 'auto', display: 'grid', gap: 8 }}>
          {user?.userRole === 'admin' && <NavLink className="btn btn-secondary" to="/admin">Admin console</NavLink>}
          <button className="btn btn-secondary" onClick={logout}><ChevronLeft size={16} /> Sign out</button>
        </div>
      </aside>
      <main style={{ minWidth: 0 }}>
        <header className="dashboard-header" style={{ height: 68, borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10, padding: '0 24px', background: 'rgba(255,254,250,.94)', position: 'sticky', top: 0, zIndex: 40 }}>
          <button className="btn btn-secondary dashboard-mobile-nav-button" aria-label="Open main navigation" aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen(true)}><Menu size={20} /></button>
          <ConnectionIndicator compact />
          <LanguageSelect />
          <span className="btn btn-secondary dashboard-user" title={user?.userName || 'User'} aria-label={`Signed in as ${user?.userName || 'User'}`} style={{ minHeight: 42 }}><UserRound size={16} /><span className="dashboard-user-name">{user?.userName || 'User'}</span></span>
        </header>
        <div className="dashboard-content" style={{ maxWidth: 1180, margin: '0 auto', padding: '24px' }}>
          <Outlet />
        </div>
      </main>
      {mobileNavOpen && (
        <div className="dashboard-mobile-nav-backdrop" onClick={() => setMobileNavOpen(false)}>
          <nav className="dashboard-mobile-nav-panel" aria-label="Main navigation" onClick={(event) => event.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <strong>Flood Alert</strong>
              <button className="btn btn-secondary" aria-label="Close main navigation" onClick={() => setMobileNavOpen(false)}><X size={20} /></button>
            </div>
            {items.map(([label, path, Icon]) => (
              <NavLink key={path} to={path} onClick={() => setMobileNavOpen(false)} className={({ isActive }) => `dashboard-mobile-nav-link${isActive ? ' active' : ''}`}>
                <Icon size={20} /> {label}
              </NavLink>
            ))}
            {user?.userRole === 'admin' && <NavLink to="/admin" onClick={() => setMobileNavOpen(false)} className="dashboard-mobile-nav-link"><UserRound size={20} /> Admin console</NavLink>}
            <button className="btn btn-secondary dashboard-mobile-nav-link" onClick={logout}><ChevronLeft size={20} /> Sign out</button>
          </nav>
        </div>
      )}
      <style>{`@media (max-width: 820px) { .app-shell { grid-template-columns: 74px minmax(0,1fr) !important; } .dashboard-sidebar { padding: 10px 8px !important; } .dashboard-sidebar a span + *, .dashboard-sidebar a svg + text { } .dashboard-sidebar a { font-size: 0; justify-content: center; } .dashboard-sidebar a svg { margin: 0; } .dashboard-sidebar nav a svg { width: 20px; height: 20px; } .dashboard-sidebar > a:first-child { font-size: 0; } } @media (max-width: 560px) { .dashboard-sidebar { display: none !important; } .app-shell { grid-template-columns: 1fr !important; } }`}</style>
    </div>
  )
}
