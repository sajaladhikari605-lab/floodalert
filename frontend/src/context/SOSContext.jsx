import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { reportService } from '../services/reportService'
import useSocket from '../hooks/useSocket'
import { useAuth } from './AuthContext'

const SOSContext = createContext(null)

const getCurrentLocation = () => new Promise((resolve, reject) => {
  if (!navigator.geolocation) {
    reject(new Error('Location sharing is not supported by this browser.'))
    return
  }

  navigator.geolocation.getCurrentPosition(
    ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
    (error) => reject(new Error(
      error.code === 1
        ? 'Location permission is required to send an SOS alert.'
        : 'Could not get your location. Please try again.'
    )),
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
  )
})

export function SOSProvider({ children }) {
  const { token } = useAuth()
  const { socket, connected } = useSocket()
  const [activeSos, setActiveSos] = useState(null)
  const [loadingSos, setLoadingSos] = useState(Boolean(token))
  const [sosError, setSosError] = useState('')
  const [locationError, setLocationError] = useState('')
  const activeSosId = activeSos?._id
  const resolvedSosIds = useRef(new Set())

  useEffect(() => {
    let active = true
    if (!token) return undefined

    reportService.activeSos()
      .then(({ data }) => {
        if (active) {
          setActiveSos(
            data.report && !resolvedSosIds.current.has(data.report._id)
              ? data.report
              : null
          )
        }
      })
      .catch((error) => {
        if (active) setSosError(error.response?.data?.message || 'Unable to check SOS status.')
      })
      .finally(() => {
        if (active) setLoadingSos(false)
      })

    return () => { active = false }
  }, [token])

  useEffect(() => {
    if (!activeSosId || !navigator.geolocation) return undefined

    let lastUpdateAt = Date.now()
    let updating = false
    const watchId = navigator.geolocation.watchPosition(
      async ({ coords }) => {
        if (updating || Date.now() - lastUpdateAt < 10000) return
        updating = true
        try {
          const { data } = await reportService.updateSosLocation(activeSosId, {
            latitude: coords.latitude,
            longitude: coords.longitude,
          })
          if (!resolvedSosIds.current.has(activeSosId)) {
            setActiveSos((current) => current?._id === activeSosId ? data.report : current)
          }
          setLocationError('')
          lastUpdateAt = Date.now()
        } catch (error) {
          setLocationError(error.response?.data?.message || 'Live location update failed. Retrying when location changes.')
        } finally {
          updating = false
        }
      },
      (error) => setLocationError(
        error.code === 1
          ? 'Location permission was denied. Your SOS is active, but live location is unavailable.'
          : 'Unable to read your live location. Your SOS remains active.'
      ),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
    )

    return () => navigator.geolocation.clearWatch(watchId)
  }, [activeSosId])

  useEffect(() => {
    if (!socket) return undefined
    const handleResolved = ({ reportId }) => {
      resolvedSosIds.current.add(reportId)
      setActiveSos((current) => current?._id === reportId ? null : current)
      setLocationError('')
    }
    socket.on('sos:resolved', handleResolved)
    return () => socket.off('sos:resolved', handleResolved)
  }, [socket])

  useEffect(() => {
    if (!connected) return
    reportService.activeSos()
      .then(({ data }) => {
        setActiveSos(
          data.report && !resolvedSosIds.current.has(data.report._id)
            ? data.report
            : null
        )
      })
      .catch((error) => setSosError(error.response?.data?.message || 'Unable to refresh SOS status.'))
  }, [connected])

  const startSos = async () => {
    setSosError('')
    setLocationError('')
    try {
      const location = await getCurrentLocation()
      const { data } = await reportService.startSos(location)
      setActiveSos(data.report)
    } catch (error) {
      setSosError(error.response?.data?.message || error.message || 'Unable to send SOS alert.')
    }
  }

  const resolveSos = async () => {
    if (!activeSos) return
    setSosError('')
    try {
      const reportId = activeSos._id
      await reportService.resolveSos(reportId)
      resolvedSosIds.current.add(reportId)
      setActiveSos(null)
      setLocationError('')
    } catch (error) {
      setSosError(error.response?.data?.message || 'Unable to close SOS alert.')
    }
  }

  return (
    <SOSContext.Provider value={{
      activeSos,
      loadingSos,
      sosError,
      locationError: locationError || (
        activeSos && !navigator.geolocation
          ? 'Location sharing is not supported. Your SOS remains active, but live updates are unavailable.'
          : ''
      ),
      startSos,
      resolveSos,
    }}>
      {children}
    </SOSContext.Provider>
  )
}

export const useSOS = () => {
  const context = useContext(SOSContext)
  if (!context) throw new Error('useSOS must be used within SOSProvider')
  return context
}
