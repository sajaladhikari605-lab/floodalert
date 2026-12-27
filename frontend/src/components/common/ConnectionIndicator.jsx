import { useEffect, useState } from 'react'
import { RefreshCcw, Wifi, WifiOff } from 'lucide-react'
import { synchronizeOfflineData } from '../../offline/syncQueue'

export default function ConnectionIndicator({ compact = false }) {
  const [online, setOnline] = useState(navigator.onLine)
  const [syncState, setSyncState] = useState('Idle')

  useEffect(() => {
    const goOnline = async () => {
      setOnline(true)
      setSyncState('Synchronizing')
      try { await synchronizeOfflineData(); setSyncState('Sync completed') }
      catch { setSyncState('Sync failed') }
    }
    const goOffline = () => { setOnline(false); setSyncState('Offline') }
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    if (navigator.onLine) goOnline()
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  return (
    <button type="button" className="btn btn-secondary" style={{ minHeight: compact ? 36 : 42, paddingInline: compact ? 10 : 14 }} title={syncState}>
      {syncState === 'Synchronizing' ? <RefreshCcw size={16} /> : online ? <Wifi size={16} /> : <WifiOff size={16} />}
      {!compact && <span>{online ? syncState : 'Offline'}</span>}
    </button>
  )
}
