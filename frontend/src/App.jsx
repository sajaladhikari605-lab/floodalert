import { Navigate, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './routes/ProtectedRoute'
import PublicLayout from './layouts/PublicLayout'
import DashboardLayout from './layouts/DashboardLayout'
import AdminLayout from './layouts/AdminLayout'
import LandingPage from './pages/public/LandingPage'
import LoginPage from './pages/auth/LoginPage'
import RegisterPage from './pages/auth/RegisterPage'
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage'
import UserDashboard from './pages/user/UserDashboard'
import AlertsPage from './pages/user/AlertsPage'
import AlertDetailPage from './pages/user/AlertDetailPage'
import MonitoringPage from './pages/user/MonitoringPage'
import MapPage from './pages/user/MapPage'
import ReportPage from './pages/user/ReportPage'
import NotificationsPage from './pages/user/NotificationsPage'
import ChatPage from './pages/user/ChatPage'
import AdminDashboard from './pages/admin/AdminDashboard'
import AdminLocationsPage from './pages/admin/AdminLocationsPage'
import AdminReportsPage from './pages/admin/AdminReportsPage'
import AdminAlertsPage from './pages/admin/AdminAlertsPage'
import AdminManagementPage from './pages/admin/AdminManagementPage'
import { useAuth } from './context/AuthContext'
import { SOSProvider } from './context/SOSContext'

export default function App() {
  const { token } = useAuth()
  return (
    <SOSProvider key={token || 'guest'}>
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/alerts" element={<AlertsPage />} />
        <Route path="/alerts/:alertId" element={<AlertDetailPage />} />
        <Route path="/monitoring" element={<MonitoringPage />} />
        <Route path="/map" element={<MapPage />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/chat" element={<ChatPage />} />
        </Route>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<DashboardLayout />}>
          <Route path="/dashboard" element={<UserDashboard />} />
          <Route path="/report" element={<ReportPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute roles={['admin']} />}>
        <Route element={<AdminLayout />}>
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/locations" element={<AdminLocationsPage />} />
          <Route path="/admin/chat" element={<ChatPage />} />
          <Route path="/admin/reports" element={<AdminReportsPage />} />
          <Route path="/admin/alerts" element={<AdminAlertsPage />} />
          <Route path="/admin/:section" element={<AdminManagementPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </SOSProvider>
  )
}
