import { useEffect, useState } from 'react'
import { adminService } from '../../services/adminService'

export default function AdminReportsPage() {
  const [reports, setReports] = useState([])
  const [error, setError] = useState('')

  const load = () => adminService.reports({ limit: 100 }).then(({ data }) => setReports(data.data || data.reports || [])).catch((err) => setError(err.response?.data?.message || 'Unable to load reports'))
  useEffect(() => { load() }, [])

  const review = async (reportId, status) => {
    try { await adminService.reviewReport(reportId, status); load() } catch (err) { setError(err.response?.data?.message || 'Unable to review report') }
  }

  return (
    <div>
      <div className="label">Community submissions</div><h1 className="page-title" style={{ margin:'7px 0 18px' }}>Flood reports</h1>
      {error && <div className="form-error">{error}</div>}
      {reports.length === 0 ? <div className="empty-state">No community reports returned.</div> : <div style={{ display:'grid',gap:10 }}>{reports.map((report) => <article className="surface" key={report._id} style={{ padding:16 }}>
        <div style={{display:'flex',justifyContent:'space-between',gap:10}}><strong>{report.reportType?.replaceAll('_',' ')}</strong><span className="badge badge-moderate">{report.verificationStatus || 'pending'}</span></div>
        <div className="muted">{[report.location?.placeName, report.location?.district, report.location?.province].filter(Boolean).join(' · ') || 'Location unavailable'}</div>
        <p className="muted">{report.description}</p>
        {report.verificationStatus === 'pending' && <div style={{display:'flex',gap:8}}><button className="btn btn-primary" onClick={() => review(report._id,'verified')}>Verify</button><button className="btn btn-danger" onClick={() => review(report._id,'rejected')}>Reject</button></div>}
      </article>)}</div>}
    </div>
  )
}
