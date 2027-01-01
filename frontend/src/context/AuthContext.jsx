import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { authService } from '../services/authService'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('flood_token'))
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('flood_user')) } catch { return null }
  })
  const [loading, setLoading] = useState(Boolean(token && !user))

  useEffect(() => {
    if (!token) return
    authService.me()
      .then(({ data }) => {
        setUser(data.user)
        localStorage.setItem('flood_user', JSON.stringify(data.user))
      })
      .catch((error) => {
        if (error.response?.status === 401) {
          setToken(null)
          setUser(null)
          localStorage.removeItem('flood_token')
          localStorage.removeItem('flood_user')
        }
      })
      .finally(() => setLoading(false))
  }, [token])

  const login = (response) => {
    setToken(response.token)
    setUser(response.user)
    localStorage.setItem('flood_token', response.token)
    localStorage.setItem('flood_user', JSON.stringify(response.user))
  }

  const logout = () => {
    setToken(null)
    setUser(null)
    localStorage.removeItem('flood_token')
    localStorage.removeItem('flood_user')
  }

  const value = useMemo(() => ({ token, user, loading, login, logout, isAuthenticated: Boolean(token) }), [token, user, loading])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
