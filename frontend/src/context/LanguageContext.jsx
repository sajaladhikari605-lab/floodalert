import { useEffect, useMemo, useState } from 'react'
import { LanguageContext } from './LanguageStore'

const supportedLanguages = ['en', 'ne']

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => {
    const saved = localStorage.getItem('flood_safety_language')
    return supportedLanguages.includes(saved) ? saved : 'en'
  })

  const setLanguage = (nextLanguage) => {
    if (!supportedLanguages.includes(nextLanguage)) {
      throw new Error(`Unsupported language: ${nextLanguage}`)
    }
    localStorage.setItem('flood_safety_language', nextLanguage)
    setLanguageState(nextLanguage)
  }

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  const value = useMemo(() => ({ language, setLanguage }), [language])
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

