import { useLanguage } from '../../context/useLanguage'

export default function LanguageSelect() {
  const { language, setLanguage } = useLanguage()
  return (
    <select
      className="field language-select"
      aria-label={language === 'ne' ? 'अनुप्रयोगको भाषा' : 'Interface and safety language'}
      value={language}
      onChange={(event) => setLanguage(event.target.value)}
    >
      <option value="en">English</option>
      <option value="ne">नेपाली</option>
    </select>
  )
}
