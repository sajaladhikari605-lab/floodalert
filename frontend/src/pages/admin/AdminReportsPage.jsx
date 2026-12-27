import { useEffect, useState } from 'react'
import { adminService } from '../../services/adminService'
import useSocket from '../../hooks/useSocket'

export default function AdminReportsPage() {
  const [reports, setReports] = useState([])
  const [error, setError] = useState('')
  const { socket } = useSocket()

  const load = () => adminService.reports({ limit: 100 })
    .then(({ data }) => {
      setReports(data.data || data.reports || [])
      setError('')
    })
    .catch((err) => setError(err.response?.data?.message || 'Unable to load reports'))
  useEffect(() => { load() }, [])

  useEffect(() => {
    if (!socket) return undefined
    const onNewReport = () => load()
    const onSosUpdate = (update) => {
      setReports((current) => current.map((report) => (
        report._id === update.reportId
          ? {
            ...report,
            location: update.location,
            sosStatus: update.sosStatus,
            lastLocationAt: update.lastLocationAt,
          }
          : report
      )))
    }
    socket.on('report:new', onNewReport)
    socket.on('sos:location', onSosUpdate)
    socket.on('sos:resolved', onSosUpdate)
    return () => {
      socket.off('report:new', onNewReport)
      socket.off('sos:location', onSosUpdate)
      socket.off('sos:resolved', onSosUpdate)
    }
  }, [socket])

  const review = async (reportId, status) => {
    try { await adminService.reviewReport(reportId, status); load() } catch (err) { setError(err.response?.data?.message || 'Unable to review report') }
  }

  const resolveSos = async (reportId) => {
    try {
      await adminService.resolveSos(reportId)
      load()
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to resolve SOS')
    }
  }

  return (
    <div>
      <div className="label">Community submissions</div><h1 className="page-title" style={{ margin:'7px 0 18px' }}>Flood reports</h1>
      {error && <div className="form-error">{error}</div>}
      {reports.length === 0 ? <div className="empty-state">No community reports returned.</div> : <div style={{ display:'grid',gap:10 }}>{reports.map((report) => <article className="surface" key={report._id} style={{ padding:16 }}>
        <div style={{display:'flex',justifyContent:'space-between',gap:10}}>
          <strong>{report.reportType === 'sos' ? 'Emergency SOS' : report.reportType?.replaceAll('_',' ')}</strong>
          <span className={`badge ${report.reportType === 'sos' && report.sosStatus === 'active' ? 'badge-danger' : 'badge-moderate'}`}>
            {report.reportType === 'sos' ? report.sosStatus : report.verificationStatus || 'pending'}
          </span>
        </div>
        <div className="muted">{[report.location?.placeName, report.location?.district, report.location?.province].filter(Boolean).join(' · ') || 'Location unavailable'}</div>
        <p className="muted">{report.description}</p>
        {report.userId && <div className="muted">Reported by {report.userId.userName || 'User'}{report.userId.userEmail ? ` · ${report.userId.userEmail}` : ''}</div>}
        {report.reportType === 'sos' && <>
          {Number.isFinite(report.location?.latitude) && Number.isFinite(report.location?.longitude) && <div style={{ marginTop: 10 }}>
            <a
              href={`https://www.google.com/maps?q=${report.location.latitude},${report.location.longitude}`}
              target="_blank"
              rel="noreferrer"
              style={{ color: '#35baf2' }}
            >
              View live location ({report.location.latitude.toFixed(5)}, {report.location.longitude.toFixed(5)})
            </a>
          </div>}
          <div className="muted" style={{ marginTop: 6 }}>
            Location updated: {report.lastLocationAt ? new Date(report.lastLocationAt).toLocaleString() : 'Not available'}
          </div>
          {report.sosStatus === 'active' && <button className="btn btn-danger" style={{ marginTop: 12 }} onClick={() => resolveSos(report._id)}>Resolve SOS</button>}
        </>}
        {report.reportType !== 'sos' && report.verificationStatus === 'pending' && <div style={{display:'flex',gap:8}}><button className="btn btn-primary" onClick={() => review(report._id,'verified')}>Verify</button><button className="btn btn-danger" onClick={() => review(report._id,'rejected')}>Reject</button></div>}
      </article>)}</div>}
    </div>
  )
}
