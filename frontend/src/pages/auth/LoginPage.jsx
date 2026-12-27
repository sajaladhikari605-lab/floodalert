import { ArrowLeft, Eye, EyeOff, LockKeyhole } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { authService } from '../../services/authService'
import { useAuth } from '../../context/AuthContext'

export default function LoginPage() {
  const [form, setForm] = useState({ userEmail: '', userPassword: '' })
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    if (!form.userEmail || !form.userPassword) return setError('Enter your email and password.')
    setLoading(true)
    try {
      const { data } = await authService.login(form)
      login(data)
      const destination = location.state?.from || (data.user.userRole === 'admin' ? '/admin' : '/dashboard')
      navigate(destination, { replace: true })
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to sign in. Please try again.')
    } finally { setLoading(false) }
  }

  return (
    <main style={{ minHeight: 'calc(100vh - 68px)', display: 'grid', placeItems: 'center', padding: 20 }}>
      <form className="surface" onSubmit={submit} style={{ width: 'min(100%,440px)', padding: 26, display: 'grid', gap: 15 }}>
        <Link to="/" className="muted" style={{ display: 'flex', alignItems: 'center', gap: 6, textDecoration: 'none', fontSize: '.9rem' }}><ArrowLeft size={16} /> Back to home</Link>
        <div><span style={{ width: 44, height: 44, borderRadius: 12, background: 'rgba(53,186,242,.12)', display: 'grid', placeItems: 'center', color: '#35baf2' }}><LockKeyhole /></span><h1 className="page-title" style={{ marginTop: 15 }}>Sign in</h1><p className="muted">Access your flood monitoring dashboard.</p></div>
        {error && <div className="form-error" role="alert">{error}</div>}
        <label><span className="label">Email</span><input className="field" type="email" autoComplete="email" value={form.userEmail} onChange={(e) => setForm({ ...form, userEmail: e.target.value })} /></label>
        <label><span className="label">Password</span><div style={{ position: 'relative' }}><input className="field" type={show ? 'text' : 'password'} autoComplete="current-password" value={form.userPassword} onChange={(e) => setForm({ ...form, userPassword: e.target.value })} /><button type="button" onClick={() => setShow(!show)} aria-label="Toggle password" style={{ position: 'absolute', right: 10, top: 9, width: 30, height: 30, border: 0, background: 'transparent', color: '#91aabd' }}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
        <button className="btn btn-primary" disabled={loading}>{loading ? 'Signing in...' : 'Sign in'}</button>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: '.86rem' }}><Link to="/forgot-password" style={{ color: '#35baf2' }}>Forgot password?</Link><Link to="/register" style={{ color: '#35baf2' }}>Create account</Link></div>
      </form>
    </main>
  )
}
