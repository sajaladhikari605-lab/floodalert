import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { authService } from '../../services/authService'

export default function RegisterPage() {
  const [form, setForm] = useState({ userName: '', userEmail: '', userPhoneNumber: '', userAddress: '', userPassword: '', confirmPassword: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()
  const update = (event) => setForm({ ...form, [event.target.name]: event.target.value })

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    if (form.userName.length < 2 || form.userPassword.length < 8) return setError('Name must be at least 2 characters and password at least 8 characters.')
    if (form.userPassword !== form.confirmPassword) return setError('Passwords do not match.')
    setLoading(true)
    try {
      await authService.register({
        userName: form.userName,
        userEmail: form.userEmail,
        userPhoneNumber: form.userPhoneNumber,
        userAddress: form.userAddress,
        userPassword: form.userPassword,
      })
      navigate('/login', { replace: true })
    } catch (err) { setError(err.response?.data?.message || 'Registration failed.') }
    finally { setLoading(false) }
  }

  return (
    <main style={{ minHeight: 'calc(100vh - 68px)', display: 'grid', placeItems: 'center', padding: 20 }}>
      <form className="surface" onSubmit={submit} style={{ width: 'min(100%,560px)', padding: 26, display: 'grid', gap: 14 }}>
        <h1 className="page-title">Create account</h1><p className="muted">Register to receive location-based alert updates.</p>
        {error && <div className="form-error">{error}</div>}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <label><span className="label">Full name</span><input className="field" name="userName" value={form.userName} onChange={update} /></label>
          <label><span className="label">Phone</span><input className="field" name="userPhoneNumber" value={form.userPhoneNumber} onChange={update} placeholder="+977..." /></label>
        </div>
        <label><span className="label">Email</span><input className="field" type="email" name="userEmail" value={form.userEmail} onChange={update} /></label>
        <label><span className="label">Address</span><input className="field" name="userAddress" value={form.userAddress} onChange={update} /></label>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <label><span className="label">Password</span><input className="field" type="password" name="userPassword" value={form.userPassword} onChange={update} /></label>
          <label><span className="label">Confirm password</span><input className="field" type="password" name="confirmPassword" value={form.confirmPassword} onChange={update} /></label>
        </div>
        <button className="btn btn-primary" disabled={loading}>{loading ? 'Creating account...' : 'Create account'}</button>
        <p style={{ textAlign: 'center', color: '#91aabd', fontSize: '.88rem' }}>Already registered? <Link to="/login" style={{ color: '#35baf2' }}>Sign in</Link></p>
      </form>
      <style>{`@media (max-width: 540px) { form > div { grid-template-columns: 1fr !important; } }`}</style>
    </main>
  )
}
