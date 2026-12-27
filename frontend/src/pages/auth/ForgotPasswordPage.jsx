import { useState } from 'react'
import { Link } from 'react-router-dom'
import { authService } from '../../services/authService'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [password, setPassword] = useState('')
  const [step, setStep] = useState(1)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const request = async (event) => {
    event.preventDefault(); setError(''); setMessage('')
    try {
      const { data } = await authService.forgotPassword({ userEmail: email })
      setMessage(data.message); setStep(2)
    } catch (err) { setError(err.response?.data?.message || 'Unable to send reset instructions.') }
  }

  const submitReset = async (event) => {
    event.preventDefault(); setError('')
    if (password.length < 8) return setError('Password must be at least 8 characters.')
    try {
      const { data } = await authService.resetPassword({ userEmail: email, otp, newPassword: password })
      setMessage(data.message)
    } catch (err) { setError(err.response?.data?.message || 'Password reset failed.') }
  }

  return (
    <main style={{ minHeight: 'calc(100vh - 68px)', display: 'grid', placeItems: 'center', padding: 20 }}>
      {step === 1 ? <form className="surface" onSubmit={request} style={{ width: 'min(100%,440px)', padding: 26, display: 'grid', gap: 14 }}>
        <h1 className="page-title">Reset password</h1><p className="muted">Request an OTP for your verified account.</p>
        {error && <div className="form-error">{error}</div>}
        {message && <div className="form-error" style={{ color: '#b9eccb', borderColor: 'rgba(72,196,122,.28)', background: 'rgba(72,196,122,.10)' }}>{message}</div>}
        <label><span className="label">Email</span><input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <button className="btn btn-primary">Send reset code</button>
      </form> : <form className="surface" onSubmit={submitReset} style={{ width: 'min(100%,440px)', padding: 26, display: 'grid', gap: 14 }}>
        <h1 className="page-title">Enter reset code</h1>
        {error && <div className="form-error">{error}</div>}
        {message && <div className="form-error" style={{ color: '#b9eccb', borderColor: 'rgba(72,196,122,.28)', background: 'rgba(72,196,122,.10)' }}>{message}</div>}
        <input className="field" placeholder="6-digit OTP" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value)} />
        <input className="field" type="password" placeholder="New password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <button className="btn btn-primary">Reset password</button>
      </form>}
      <Link to="/login" style={{ position: 'fixed', left: 20, bottom: 20, color: '#35baf2' }}>Back to sign in</Link>
    </main>
  )
}
