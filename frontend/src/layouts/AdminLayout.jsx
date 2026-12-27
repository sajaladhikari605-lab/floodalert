import { BarChart3, Droplets, FileText, LogOut, MapPin, Menu, MessageCircle, TriangleAlert, Users, Workflow, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import ConnectionIndicator from '../components/common/ConnectionIndicator'
import LanguageSelect from '../components/common/LanguageSelect'

const items = [
  ['Overview', '/admin', BarChart3],
  ['Locations', '/admin/locations', MapPin],
  ['Chat', '/admin/chat', MessageCircle],
  ['Reports', '/admin/reports', FileText],
  ['Users', '/admin/users', Users],
  ['Alerts', '/admin/alerts', TriangleAlert],
  ['Readings', '/admin/readings', Droplets],
  ['Activity', '/admin/activity', Workflow],
]

export default function AdminLayout() {
  const { logout } = useAuth()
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
    <div className="app-shell admin-shell" style={{ display: 'grid', gridTemplateColumns: '220px minmax(0,1fr)' }}>
      <aside className="admin-sidebar" style={{ height: '100vh', position: 'sticky', top: 0, borderRight: '1px solid var(--border)', background: '#091925', padding: 16 }}>
        <NavLink to="/dashboard" style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#eff8fc', textDecoration: 'none', fontWeight: 850, padding: '8px 6px 22px' }}>
          <Droplets size={20} /> Admin Console
        </NavLink>
        <nav style={{ display: 'grid', gap: 4 }}>
          {items.map(([label, path, Icon]) => <NavLink key={path} title={label} aria-label={label} to={path} style={({ isActive }) => ({ display: 'flex', gap: 10, alignItems: 'center', minHeight: 42, borderRadius: 8, padding: '0 10px', color: isActive ? '#ecf9ff' : '#91aabd', background: isActive ? 'rgba(53,186,242,.12)' : 'transparent', textDecoration: 'none' })}><Icon size={17} /> {label}</NavLink>)}
        </nav>
        <button className="btn btn-secondary" style={{ position: 'absolute', bottom: 16, left: 16, right: 16 }} onClick={logout} aria-label="Sign out"><LogOut size={17} /> Sign out</button>
      </aside>
      <main className="admin-main" style={{ minWidth: 0, padding: 24 }}>
        <header className="dashboard-header admin-header">
          <button className="btn btn-secondary dashboard-mobile-nav-button" aria-label="Open admin navigation" aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen(true)}><Menu size={20} /></button>
          <ConnectionIndicator compact />
          <LanguageSelect />
        </header>
        <div className="admin-content"><Outlet /></div>
      </main>
      {mobileNavOpen && (
        <div className="dashboard-mobile-nav-backdrop" onClick={() => setMobileNavOpen(false)}>
          <nav className="dashboard-mobile-nav-panel" aria-label="Admin navigation" onClick={(event) => event.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <strong>Admin Console</strong>
              <button className="btn btn-secondary" aria-label="Close admin navigation" onClick={() => setMobileNavOpen(false)}><X size={20} /></button>
            </div>
            {items.map(([label, path, Icon]) => (
              <NavLink key={path} to={path} onClick={() => setMobileNavOpen(false)} className={({ isActive }) => `dashboard-mobile-nav-link${isActive ? ' active' : ''}`}>
                <Icon size={20} /> {label}
              </NavLink>
            ))}
            <button className="btn btn-secondary dashboard-mobile-nav-link" onClick={logout}><LogOut size={20} /> Sign out</button>
          </nav>
        </div>
      )}
    </div>
  )
}
