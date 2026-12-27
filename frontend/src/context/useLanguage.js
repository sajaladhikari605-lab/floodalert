import { useContext } from 'react'
import { LanguageContext } from './LanguageStore'

export function useLanguage() {
  return useContext(LanguageContext)
}
