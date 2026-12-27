export const formatAlertLocationName = (location) => {
  if (!location) return 'Location unavailable'

  const locationName = location.locationName || ''
  const riverName = (location.riverName || '')
    .replace(/\s*-\s*synthetic demo site$/i, '')
    .trim()
  const isSampleSite = /^DEMO ONLY\s*-/i.test(locationName)
    || /synthetic demo site/i.test(location.riverName || '')
  const cleanedName = locationName
    .replace(/^DEMO ONLY\s*-\s*/i, '')
    .replace(/\s*\(not an official gauge\)\s*$/i, '')
    .trim()

  if (isSampleSite) {
    return `${riverName || cleanedName || 'River'} sample site`
  }
  return cleanedName || riverName || 'Location unavailable'
}
