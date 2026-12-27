import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { adminService } from '../../services/adminService'

export default function AdminManagementPage() {
  const { section } = useParams()
  const [items, setItems] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    const loaders = {
      users: () => adminService.users({ limit: 100 }),
      readings: () => adminService.readings({ limit: 100 }),
      alerts: () => adminService.alerts({ limit: 100 }),
      activity: () => adminService.activity({ limit: 100 }),
    }
    if (!loaders[section]) { setItems([]); return }
    loaders[section]().then(({ data }) => setItems(data.data || data.users || data.readings || data.alerts || data.activity || [])).catch((err) => setError(err.response?.data?.message || `Unable to load ${section}`))
  }, [section])

  const title = section ? section[0].toUpperCase() + section.slice(1) : 'Management'

  return (
    <div>
      <div className="label">Administration</div><h1 className="page-title" style={{ margin:'7px 0 18px' }}>{title}</h1>
      {error && <div className="form-error">{error}</div>}
      {items.length === 0 ? <div className="empty-state">No {section} data returned.</div> : <div className="surface" style={{ overflowX:'auto' }}>
        <table style={{ width:'100%',borderCollapse:'collapse' }}>
          <tbody>{items.map((item,index) => <tr key={item._id || index} style={{ borderBottom:'1px solid var(--border)' }}>
            {Object.entries(item).slice(0,6).map(([key,value]) => <td key={key} style={{ padding:12,verticalAlign:'top',fontSize:'13px' }}><div className="label">{key}</div><div style={{marginTop:4}}>{typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value ?? '-')}</div></td>)}
          </tr>)}</tbody>
        </table>
      </div>}
    </div>
  )
}
